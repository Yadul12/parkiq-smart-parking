import math
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
import numpy as np
import pandas as pd
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Booking, OccupancySnapshot, ParkingFacility, ParkingSlot, User

settings = get_settings()

# Realistic urban demand curves by facility archetype (24 hours)
ARCHETYPE_HOURLY_PRIORS: dict[str, list[float]] = {
    "corporate_hub": [
        12, 10, 9, 8, 10, 14, 24, 46, 74, 91, 95, 93,
        88, 90, 92, 89, 84, 72, 54, 38, 26, 20, 16, 13,
    ],
    "mall": [
        15, 11, 9, 8, 8, 10, 14, 19, 26, 38, 52, 67,
        79, 85, 84, 82, 86, 91, 94, 92, 84, 66, 40, 22,
    ],
    "airport": [
        58, 52, 48, 54, 66, 78, 84, 86, 82, 78, 76, 75,
        74, 76, 79, 82, 85, 88, 90, 89, 86, 80, 72, 64,
    ],
    "metro": [
        10, 8, 7, 7, 9, 18, 38, 68, 89, 93, 86, 76,
        72, 74, 76, 79, 84, 88, 76, 56, 36, 24, 16, 12,
    ],
    "high_street": [
        18, 12, 9, 8, 9, 12, 18, 28, 42, 58, 70, 78,
        84, 86, 82, 79, 83, 89, 93, 91, 82, 62, 38, 24,
    ],
}

ELASTICITY_BY_TYPE: dict[str, float] = {
    "corporate_hub": -0.36,
    "airport": -0.28,
    "mall": -0.52,
    "high_street": -0.48,
    "metro": -0.62,
}


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    return round(2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a)), 2)


def classify_demand_level(occ_pct: float) -> str:
    if occ_pct >= 85.0:
        return "Peak Surge"
    if occ_pct >= 70.0:
        return "High"
    if occ_pct >= 45.0:
        return "Moderate"
    return "Low"


def get_ai_engine_status() -> dict[str, Any]:
    if settings.gemini_api_key:
        return {
            "provider": "gemini",
            "model": "gemini-4-hydrogen",
            "mode": "live_llm",
            "label": "Gemini 4 Hydrogen + ParkIQ Quantitative Engine",
        }
    if settings.openai_api_key:
        return {
            "provider": "openai",
            "model": "gpt-4o-mini",
            "mode": "live_llm",
            "label": "OpenAI + ParkIQ Quantitative Engine",
        }
    return {
        "provider": "parkiq_quant_fallback",
        "model": "parkiq-demand-v1.4",
        "mode": "deterministic_fallback",
        "label": "ParkIQ Quantitative AI Engine (Local Fallback — No LLM API Key Set)",
    }


def _get_live_slot_counts(db: Session, facility_id: int) -> dict[str, int]:
    rows = db.execute(
        select(ParkingSlot.status, func.count(ParkingSlot.id))
        .where(ParkingSlot.facility_id == facility_id)
        .group_by(ParkingSlot.status)
    ).all()
    counts = {"available": 0, "occupied": 0, "reserved": 0, "maintenance": 0}
    for status_name, cnt in rows:
        counts[status_name] = int(cnt)
    return counts


def predict_facility_demand(
    db: Session,
    facility: ParkingFacility,
    horizon_hours: int = 24,
    start_dt: datetime | None = None,
) -> dict[str, Any]:
    now = start_dt or datetime.now(timezone.utc)
    # IST offset (+05:30) for realistic Indian metro rush-hour alignment
    ist_offset = timedelta(hours=5, minutes=30)
    local_now = now + ist_offset

    counts = _get_live_slot_counts(db, facility.id)
    total = max(facility.total_slots, sum(counts.values()), 1)
    live_occ_pct = ((counts["occupied"] + counts["reserved"]) / total) * 100.0

    # Load historical occupancy snapshots into Pandas
    hist_rows = db.execute(
        select(
            OccupancySnapshot.hour_of_day,
            OccupancySnapshot.day_of_week,
            OccupancySnapshot.occupancy_rate,
        ).where(OccupancySnapshot.facility_id == facility.id)
    ).all()

    hist_df = pd.DataFrame(hist_rows, columns=["hour", "dow", "occ"])
    priors = ARCHETYPE_HOURLY_PRIORS.get(facility.facility_type, ARCHETYPE_HOURLY_PRIORS["mall"])

    # Compute current baseline drift so near-term hours smoothly anchor to simulated live occupancy
    curr_hour = local_now.hour
    curr_dow = local_now.weekday()
    curr_hist = hist_df[(hist_df["hour"] == curr_hour) & (hist_df["dow"] == curr_dow)]["occ"]
    curr_expected = float(curr_hist.mean()) if not curr_hist.empty else priors[curr_hour]
    live_delta = live_occ_pct - curr_expected

    forecast = []
    peak_hours = []
    best_off_peak = None

    for h in range(horizon_hours):
        target_utc = now + timedelta(hours=h)
        target_local = target_utc + ist_offset
        hr = target_local.hour
        dow = target_local.weekday()
        is_weekend = dow >= 5

        matched = hist_df[(hist_df["hour"] == hr) & (hist_df["dow"] == dow)]["occ"]
        matched_hr = hist_df[hist_df["hour"] == hr]["occ"]

        prior_val = priors[hr]
        if facility.facility_type == "corporate_hub" and is_weekend:
            prior_val *= 0.45
        elif facility.facility_type in ("mall", "high_street") and is_weekend:
            prior_val = min(97.0, prior_val * 1.14)

        if not matched.empty:
            empirical = float(matched.mean())
            std_dev = float(matched.std(ddof=0)) if len(matched) > 1 else 6.5
            blended = 0.72 * empirical + 0.28 * prior_val
        elif not matched_hr.empty:
            empirical = float(matched_hr.mean())
            std_dev = float(matched_hr.std(ddof=0)) if len(matched_hr) > 1 else 8.0
            blended = 0.60 * empirical + 0.40 * prior_val
        else:
            std_dev = 8.5
            blended = prior_val

        # Exponential decay of current live occupancy delta over next 4 hours
        decay = math.exp(-h / 2.5)
        predicted_occ = max(6.0, min(98.0, blended + live_delta * decay))
        margin = max(4.0, min(14.0, std_dev * (1.0 + h * 0.018)))
        ci_low = max(4.0, round(predicted_occ - margin, 1))
        ci_high = min(99.0, round(predicted_occ + margin, 1))
        predicted_occ_r = round(predicted_occ, 1)

        pred_occupied = int(round((predicted_occ_r / 100.0) * total))
        pred_avail = max(0, total - pred_occupied - counts["maintenance"])
        demand_lvl = classify_demand_level(predicted_occ_r)
        is_peak = predicted_occ_r >= 78.0

        point = {
            "hour_offset": h,
            "timestamp": target_utc.isoformat(),
            "local_hour": hr,
            "hour_label": target_local.strftime("%I %p").lstrip("0"),
            "day_label": target_local.strftime("%a"),
            "predicted_occupancy_pct": predicted_occ_r,
            "confidence_low_pct": ci_low,
            "confidence_high_pct": ci_high,
            "predicted_occupied_slots": pred_occupied,
            "predicted_available_slots": pred_avail,
            "demand_level": demand_lvl,
            "is_peak": is_peak,
        }
        forecast.append(point)
        if is_peak:
            peak_hours.append(point)
        if best_off_peak is None or predicted_occ_r < best_off_peak["predicted_occupancy_pct"]:
            best_off_peak = point

    # Group contiguous peak windows
    peak_windows = []
    if peak_hours:
        start_p = peak_hours[0]
        prev_p = peak_hours[0]
        max_occ = start_p["predicted_occupancy_pct"]
        for p in peak_hours[1:]:
            if p["hour_offset"] == prev_p["hour_offset"] + 1:
                prev_p = p
                max_occ = max(max_occ, p["predicted_occupancy_pct"])
            else:
                peak_windows.append(
                    {
                        "window": f"{start_p['day_label']} {start_p['hour_label']} - {prev_p['hour_label']}",
                        "peak_occupancy_pct": max_occ,
                        "severity": classify_demand_level(max_occ),
                    }
                )
                start_p = prev_p = p
                max_occ = p["predicted_occupancy_pct"]
        peak_windows.append(
            {
                "window": f"{start_p['day_label']} {start_p['hour_label']} - {prev_p['hour_label']}",
                "peak_occupancy_pct": max_occ,
                "severity": classify_demand_level(max_occ),
            }
        )

    peak_point = max(forecast, key=lambda x: x["predicted_occupancy_pct"])
    avg_next_3h = round(float(np.mean([f["predicted_occupancy_pct"] for f in forecast[:3]])), 1)
    avg_24h = round(float(np.mean([f["predicted_occupancy_pct"] for f in forecast[:24]])), 1)

    return {
        "facility_id": facility.id,
        "facility_name": facility.name,
        "facility_type": facility.facility_type,
        "total_slots": total,
        "current_simulated_occupancy_pct": round(live_occ_pct, 1),
        "avg_next_3h_occupancy_pct": avg_next_3h,
        "avg_24h_occupancy_pct": avg_24h,
        "peak_occupancy_pct": peak_point["predicted_occupancy_pct"],
        "peak_hour_label": f"{peak_point['day_label']} {peak_point['hour_label']}",
        "best_off_peak_label": f"{best_off_peak['day_label']} {best_off_peak['hour_label']}" if best_off_peak else "N/A",
        "peak_windows": peak_windows[:4],
        "forecast": forecast,
        "model_metadata": {
            "method": "Seasonal Decomposition + Historical DOW/Hour Empirical Blending + Exponential Live Decay",
            "data_notice": "Forecast derived from synthetic historical snapshots and simulated slot telemetry",
        },
    }


def generate_pricing_recommendations(db: Session) -> list[dict[str, Any]]:
    facilities = db.execute(select(ParkingFacility).order_by(ParkingFacility.id)).scalars().all()
    recommendations = []

    for f in facilities:
        pred = predict_facility_demand(db, f, horizon_hours=24)
        occ_now = pred["current_simulated_occupancy_pct"]
        occ_3h = pred["avg_next_3h_occupancy_pct"]
        peak_occ = pred["peak_occupancy_pct"]
        blended_demand = 0.45 * occ_now + 0.55 * occ_3h

        # Compute optimal dynamic multiplier using demand curve & elasticity guardrails
        elasticity = ELASTICITY_BY_TYPE.get(f.facility_type, -0.45)

        if blended_demand >= 86.0:
            raw_mult = 1.32
            strategy = "Surge Capture"
            urgency = "high"
        elif blended_demand >= 75.0:
            raw_mult = 1.18
            strategy = "Peak Yield Optimization"
            urgency = "medium"
        elif blended_demand >= 58.0:
            raw_mult = 1.05
            strategy = "Balanced Yield"
            urgency = "low"
        elif blended_demand >= 40.0:
            raw_mult = 0.94
            strategy = "Demand Stimulus"
            urgency = "medium"
        else:
            raw_mult = 0.85
            strategy = "Off-Peak Fill Incentive"
            urgency = "high"

        # Round to nearest ₹5 for clean Indian consumer UX
        raw_target = f.base_hourly_rate * raw_mult
        clamped = max(f.min_hourly_rate, min(f.max_hourly_rate, raw_target))
        recommended_rate = float(round(clamped / 5.0) * 5.0)
        recommended_rate = max(f.min_hourly_rate, min(f.max_hourly_rate, recommended_rate))

        price_delta = round(recommended_rate - f.current_hourly_rate, 2)
        price_delta_pct = round((price_delta / max(f.current_hourly_rate, 1.0)) * 100.0, 1)

        # Elasticity-based revenue & occupancy projection
        pct_price_change_from_curr = (recommended_rate - f.current_hourly_rate) / max(f.current_hourly_rate, 1.0)
        expected_occ_shift_rel = elasticity * pct_price_change_from_curr
        # When occupancy is near capacity (>85%), slight price increases barely reduce realized fills (excess demand absorbs it)
        if blended_demand >= 82.0 and pct_price_change_from_curr > 0:
            expected_occ_shift_rel *= 0.35

        new_occ_est = max(15.0, min(97.0, blended_demand * (1.0 + expected_occ_shift_rel)))
        occ_change_pp = round(new_occ_est - blended_demand, 1)

        curr_rev_idx = blended_demand * f.current_hourly_rate
        new_rev_idx = new_occ_est * recommended_rate
        rev_lift_pct = round(((new_rev_idx - curr_rev_idx) / max(curr_rev_idx, 1.0)) * 100.0, 1)
        if abs(price_delta) < 1.0:
            rev_lift_pct = 0.0
            occ_change_pp = 0.0

        # Estimate daily INR uplift across 12 effective active hours
        curr_daily_rev = (blended_demand / 100.0) * f.total_slots * f.current_hourly_rate * 10.5
        daily_gain_inr = round(curr_daily_rev * (rev_lift_pct / 100.0), 0)

        factors = [
            {
                "factor": "3-Hour Demand Forecast",
                "signal": f"{occ_3h:.1f}% predicted utilization",
                "impact": "+Pricing Power" if occ_3h >= 72 else ("Neutral" if occ_3h >= 50 else "-Discount to Fill"),
            },
            {
                "factor": "Price Elasticity Profile",
                "signal": f"e = {elasticity:.2f} ({f.facility_type.replace('_', ' ').title()})",
                "impact": "Inelastic (high margin capture)" if abs(elasticity) < 0.42 else "Elastic (volume sensitive)",
            },
            {
                "factor": "24h Peak Intensity",
                "signal": f"{peak_occ:.1f}% peak at {pred['peak_hour_label']}",
                "impact": "Peak congestion window detected" if peak_occ >= 80 else "Moderate peak curve",
            },
            {
                "factor": "Guardrail Bounds",
                "signal": f"₹{int(f.min_hourly_rate)} – ₹{int(f.max_hourly_rate)}/hr policy cap",
                "impact": "Within consumer fairness cap",
            },
        ]

        explanation = (
            f"{f.name} is tracking at {occ_now:.0f}% simulated occupancy with a {occ_3h:.0f}% next-3-hour forecast. "
            + (
                f"Raising the rate from ₹{int(f.current_hourly_rate)} to ₹{int(recommended_rate)}/hr captures peak willingness-to-pay "
                f"while staying within the ₹{int(f.max_hourly_rate)}/hr fairness cap, projecting +{rev_lift_pct:.1f}% revenue lift."
                if price_delta > 0
                else (
                    f"Lowering the rate from ₹{int(f.current_hourly_rate)} to ₹{int(recommended_rate)}/hr stimulates price-sensitive fill "
                    f"during slack demand, projecting {occ_change_pp:+.1f} pp occupancy gain."
                    if price_delta < 0
                    else f"Current rate of ₹{int(f.current_hourly_rate)}/hr is already aligned with optimal yield for current simulated demand."
                )
            )
        )

        recommendations.append(
            {
                "facility_id": f.id,
                "facility_name": f.name,
                "zone": f.zone,
                "facility_type": f.facility_type,
                "total_slots": f.total_slots,
                "base_hourly_rate": f.base_hourly_rate,
                "current_hourly_rate": f.current_hourly_rate,
                "recommended_hourly_rate": recommended_rate,
                "min_hourly_rate": f.min_hourly_rate,
                "max_hourly_rate": f.max_hourly_rate,
                "dynamic_pricing_enabled": f.dynamic_pricing_enabled,
                "price_delta_inr": price_delta,
                "price_delta_pct": price_delta_pct,
                "current_occupancy_pct": occ_now,
                "forecast_3h_occupancy_pct": occ_3h,
                "peak_occupancy_pct": peak_occ,
                "peak_hour_label": pred["peak_hour_label"],
                "strategy_tag": strategy,
                "urgency": urgency,
                "projected_revenue_lift_pct": rev_lift_pct,
                "projected_daily_gain_inr": daily_gain_inr,
                "projected_occupancy_change_pp": occ_change_pp,
                "confidence_score": 89 if abs(price_delta) >= 5 else 94,
                "explanation": explanation,
                "explainable_factors": factors,
                "is_actionable": abs(price_delta) >= 5.0,
            }
        )

    recommendations.sort(key=lambda r: abs(r["projected_daily_gain_inr"]), reverse=True)
    return recommendations


def score_facility_for_user(
    facility: ParkingFacility,
    available_slots: int,
    occupancy_rate: float,
    predicted_next_hr_occ: float,
    median_rate: float,
    distance_km: float | None,
    user: User | None,
    past_facility_ids: set[int],
    vehicle_type: str | None = None,
) -> tuple[float, str, dict[str, float]]:
    # 1. Availability & Forecast Stability (35 pts)
    avail_ratio = available_slots / max(facility.total_slots, 1)
    forecast_avail_ratio = max(0.0, (100.0 - predicted_next_hr_occ) / 100.0)
    avail_score = (0.55 * avail_ratio + 0.45 * forecast_avail_ratio) * 100.0

    # 2. Price Value vs Corridor Median (25 pts)
    price_ratio = median_rate / max(facility.current_hourly_rate, 1.0)
    price_score = max(20.0, min(100.0, price_ratio * 78.0))

    # 3. Proximity Score (25 pts)
    if distance_km is not None:
        prox_score = max(15.0, min(100.0, 100.0 - distance_km * 4.5))
    else:
        prox_score = 72.0

    # 4. Preference & Personalization Match (15 pts)
    pref_score = 55.0
    matched_prefs: list[str] = []
    target_vtype = vehicle_type or (user.vehicle_type if user else "4W")
    fac_amenities = set(facility.amenities or [])

    if target_vtype == "EV" and "EV Fast Charging" in fac_amenities:
        pref_score += 30.0
        matched_prefs.append("EV Fast Charging")
    if user and user.preferred_amenities:
        overlap = [a for a in user.preferred_amenities if a in fac_amenities]
        if overlap:
            pref_score += min(25.0, len(overlap) * 10.0)
            for o in overlap:
                if o not in matched_prefs:
                    matched_prefs.append(o)
    if facility.id in past_facility_ids:
        pref_score += 15.0
        matched_prefs.append("Previously Booked")
    pref_score = min(100.0, pref_score)

    total_score = round(
        0.35 * avail_score + 0.25 * price_score + 0.25 * prox_score + 0.15 * pref_score,
        1,
    )

    # Craft crisp human-readable explainable rationale
    reasons = []
    if predicted_next_hr_occ <= 62.0:
        reasons.append(f"High predicted availability ({100 - int(predicted_next_hr_occ)}% free next hr)")
    elif available_slots >= 8:
        reasons.append(f"{available_slots} simulated bays open now")
    if facility.current_hourly_rate <= median_rate:
        diff = int(round(median_rate - facility.current_hourly_rate))
        if diff >= 5:
            reasons.append(f"₹{diff}/hr below area median")
        else:
            reasons.append("Competitive corridor pricing")
    if distance_km is not None and distance_km <= 5.0:
        reasons.append(f"Only {distance_km:.1f} km away")
    if matched_prefs:
        reasons.append(f"Matches your {', '.join(matched_prefs[:2])} preference")
    if not reasons:
        reasons.append(f"Top-rated ({facility.rating}★) {facility.facility_type.replace('_', ' ')} hub")

    breakdown = {
        "availability": round(avail_score, 1),
        "price_value": round(price_score, 1),
        "proximity": round(prox_score, 1),
        "personalization": round(pref_score, 1),
    }
    return total_score, " • ".join(reasons[:3]), breakdown


def ask_parkiq_ai(
    db: Session,
    prompt: str,
    role_context: str,
    user: User | None = None,
    facility_id: int | None = None,
) -> dict[str, Any]:
    engine_meta = get_ai_engine_status()
    facilities = db.execute(select(ParkingFacility).order_by(ParkingFacility.id)).scalars().all()
    pricing_recs = generate_pricing_recommendations(db)

    # Build grounded real-time context snapshot from PostgreSQL
    fac_lines = []
    best_avail = None
    best_price = None
    for f in facilities:
        cnt = _get_live_slot_counts(db, f.id)
        avail = cnt["available"]
        occ_pct = round(((cnt["occupied"] + cnt["reserved"]) / max(f.total_slots, 1)) * 100.0, 1)
        fac_lines.append(
            f"- {f.name} ({f.zone}, {f.facility_type}): ₹{int(f.current_hourly_rate)}/hr, "
            f"{avail}/{f.total_slots} simulated available ({occ_pct}% occupied), rating {f.rating}, amenities={', '.join(f.amenities)}"
        )
        if best_avail is None or avail > best_avail[1]:
            best_avail = (f, avail, occ_pct)
        if best_price is None or f.current_hourly_rate < best_price.current_hourly_rate:
            best_price = f

    top_pricing = pricing_recs[0] if pricing_recs else None

    system_instruction = (
        "You are ParkIQ AI, an intelligent mobility, smart-parking, and revenue-optimization assistant. "
        "Always be concise, quantitative, and explainable. Use INR (₹) currency. "
        "CRITICAL INTEGRITY RULE: Always refer to slot availability and telemetry as simulated/synthetic demo data, never live IoT sensor data. "
        f"Current user role context: {role_context}.\n\n"
        "Current ParkIQ NCR Facilities Snapshot (Simulated Telemetry):\n"
        + "\n".join(fac_lines)
        + (
            f"\n\nTop AI Dynamic Pricing Opportunity: {top_pricing['facility_name']} "
            f"(Current ₹{int(top_pricing['current_hourly_rate'])}/hr -> Recommended ₹{int(top_pricing['recommended_hourly_rate'])}/hr, "
            f"Projected Lift {top_pricing['projected_revenue_lift_pct']:+.1f}%, Strategy: {top_pricing['strategy_tag']})."
            if top_pricing
            else ""
        )
    )

    # 1. Try Gemini API (current google-genai Interactions API with gemini-4-hydrogen)
    if settings.gemini_api_key:
        try:
            from google import genai

            client = genai.Client(api_key=settings.gemini_api_key)
            interaction = client.interactions.create(
                model="gemini-4-hydrogen",
                system_instruction=system_instruction,
                input=prompt,
            )
            if interaction.output_text:
                return {
                    "answer": interaction.output_text,
                    "engine": engine_meta,
                    "grounded_highlights": [
                        f"Best availability: {best_avail[0].name} ({best_avail[1]} open bays)" if best_avail else "",
                        f"Lowest rate: {best_price.name} (₹{int(best_price.current_hourly_rate)}/hr)" if best_price else "",
                    ],
                }
        except Exception:
            engine_meta = {
                "provider": "parkiq_quant_fallback",
                "model": "parkiq-demand-v1.4",
                "mode": "fallback_after_error",
                "label": "ParkIQ Quantitative Fallback (Gemini API unavailable)",
            }

    # 2. Try OpenAI API if configured
    if settings.openai_api_key:
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": system_instruction},
                            {"role": "user", "content": prompt},
                        ],
                        "temperature": 0.3,
                        "max_tokens": 350,
                    },
                )
                if resp.status_code == 200:
                    text = resp.json()["choices"][0]["message"]["content"]
                    return {
                        "answer": text,
                        "engine": engine_meta,
                        "grounded_highlights": [],
                    }
        except Exception:
            pass

    # 3. Grounded Quantitative Fallback (always works out of the box with real DB numbers!)
    q = prompt.lower()
    highlights = []
    if role_context == "operator" or any(w in q for w in ("price", "pricing", "revenue", "surge", "yield", "peak")):
        top3 = pricing_recs[:3]
        lines = [
            "### ParkIQ Revenue & Demand Intelligence (Simulated Telemetry)",
            "",
            "Based on live PostgreSQL occupancy snapshots and 24-hour demand forecasting:",
        ]
        for r in top3:
            lines.append(
                f"- **{r['facility_name']}** ({r['strategy_tag']}): Current **₹{int(r['current_hourly_rate'])}/hr** → "
                f"Recommend **₹{int(r['recommended_hourly_rate'])}/hr** (`{r['price_delta_pct']:+.1f}%`). "
                f"3h forecast is **{r['forecast_3h_occupancy_pct']:.0f}%**, peak hits **{r['peak_occupancy_pct']:.0f}%** at {r['peak_hour_label']}. "
                f"Projected impact: **{r['projected_revenue_lift_pct']:+.1f}%** (~₹{int(r['projected_daily_gain_inr'])}/day)."
            )
            highlights.append(f"{r['facility_name']}: ₹{int(r['recommended_hourly_rate'])}/hr ({r['strategy_tag']})")
        lines.append("")
        lines.append("_Tip: Open the **AI Pricing Engine** tab to apply any recommendation in one click with full audit logging._")
        answer = "\n".join(lines)
    elif role_context == "admin" or any(w in q for w in ("funnel", "cohort", "retention", "experiment", "a/b", "conversion")):
        answer = (
            "### ParkIQ Product Analytics & Experimentation Brief\n\n"
            "- **Highest-Leverage Experiment**: *AI Dynamic Pricing* (`exp_dynamic_pricing`) drove a statistically significant lift in Revenue per Available Slot (RevPAS) while keeping cancellation guardrails flat.\n"
            "- **Conversion Optimization**: *Personalized AI Recommendations* (`exp_personalized_recs`) reduces search-to-booking drop-off by prioritizing facilities with >35% predicted arrival availability.\n"
            "- **Retention Driver**: *Contextual Arrival & Expiry Reminders* (`exp_contextual_reminders`) increases 30-day repeat booking propensity by reducing overstay anxiety.\n\n"
            "_All experiment outcomes and baseline cohorts reflect clearly labeled synthetic/simulated data._"
        )
        highlights = ["Dynamic Pricing: Positive RevPAS Lift", "Personalized Search: Higher Funnel Conversion"]
    else:
        ev_facs = [f for f in facilities if "EV Fast Charging" in (f.amenities or [])]
        if "ev" in q or "charg" in q:
            picks = ev_facs[:3]
            intro = "Here are the top **EV-ready smart parking hubs** (based on simulated availability):"
        elif "cheap" in q or "budget" in q or "low" in q or "metro" in q:
            picks = sorted(facilities, key=lambda x: x.current_hourly_rate)[:3]
            intro = "Here are the **most budget-friendly parking hubs** right now (simulated availability):"
        elif "airport" in q or "flight" in q or "aerocity" in q:
            picks = [f for f in facilities if f.facility_type == "airport"] + sorted(facilities, key=lambda x: x.rating, reverse=True)[:2]
            intro = "Recommended **Airport & Executive Parking** options (simulated availability):"
        else:
            picks = sorted(facilities, key=lambda x: (-x.rating, x.current_hourly_rate))[:3]
            intro = "Here are your **AI-recommended NCR parking hubs** balancing simulated availability, price, and amenities:"

        lines = [intro, ""]
        for f in picks[:3]:
            cnt = _get_live_slot_counts(db, f.id)
            pred = predict_facility_demand(db, f, horizon_hours=6)
            next_hr = pred["forecast"][1]["predicted_occupancy_pct"] if len(pred["forecast"]) > 1 else pred["current_simulated_occupancy_pct"]
            lines.append(
                f"- **{f.name}** ({f.zone}) — **₹{int(f.current_hourly_rate)}/hr** | "
                f"**{cnt['available']}/{f.total_slots}** simulated slots open | "
                f"Next-hr demand: **{classify_demand_level(next_hr)} ({next_hr:.0f}%)** | "
                f"Amenities: {', '.join(f.amenities[:3])}"
            )
            highlights.append(f"{f.name}: ₹{int(f.current_hourly_rate)}/hr ({cnt['available']} open)")
        lines.append("")
        lines.append("_Note: Availability reflects ParkIQ's simulated telemetry engine for demo purposes._")
        answer = "\n".join(lines)

    return {
        "answer": answer,
        "engine": engine_meta,
        "grounded_highlights": [h for h in highlights if h],
    }
