import numpy as np
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import get_optional_user
from app.database import get_db
from app.models import Booking, ParkingFacility, ParkingSlot, User
from app.schemas import AiAssistantRequest, DemandPredictionRequest
from app.services.ai_engine import (
    ask_parkiq_ai,
    classify_demand_level,
    generate_pricing_recommendations,
    get_ai_engine_status,
    haversine_km,
    predict_facility_demand,
    score_facility_for_user,
)

router = APIRouter(prefix="/api/ai", tags=["AI Intelligence"])


@router.get("/status")
def ai_status():
    return get_ai_engine_status()


@router.post("/predict-demand")
def predict_demand(payload: DemandPredictionRequest, db: Session = Depends(get_db)):
    facility = db.get(ParkingFacility, payload.facility_id)
    if not facility:
        raise HTTPException(status_code=404, detail="Facility not found.")
    return predict_facility_demand(db, facility, horizon_hours=payload.horizon_hours)


@router.get("/forecast/{facility_id}")
def forecast_availability(
    facility_id: int,
    horizon_hours: int = Query(default=24, ge=6, le=72),
    db: Session = Depends(get_db),
):
    facility = db.get(ParkingFacility, facility_id)
    if not facility:
        raise HTTPException(status_code=404, detail="Facility not found.")
    return predict_facility_demand(db, facility, horizon_hours=horizon_hours)


@router.get("/recommendations")
def personalized_recommendations(
    user_lat: float = Query(default=28.4950),
    user_lng: float = Query(default=77.0895),
    vehicle_type: str | None = Query(default=None),
    limit: int = Query(default=4, ge=1, le=8),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    facilities = db.execute(select(ParkingFacility).order_by(ParkingFacility.id)).scalars().all()
    if not facilities:
        return {"engine": get_ai_engine_status(), "recommendations": []}

    median_rate = float(np.median([f.current_hourly_rate for f in facilities]))
    past_ids: set[int] = set()
    if current_user:
        past_ids = set(
            db.execute(
                select(Booking.facility_id)
                .where(Booking.user_id == current_user.id, Booking.status != "cancelled")
                .distinct()
            ).scalars().all()
        )

    ranked = []
    for f in facilities:
        counts_rows = db.execute(
            select(ParkingSlot.status, func.count(ParkingSlot.id))
            .where(ParkingSlot.facility_id == f.id)
            .group_by(ParkingSlot.status)
        ).all()
        counts = {st: int(cnt) for st, cnt in counts_rows}
        avail = counts.get("available", 0)
        occ_n = counts.get("occupied", 0) + counts.get("reserved", 0)
        total = max(f.total_slots, 1)
        occ_rate = round((occ_n / total) * 100.0, 1)

        pred = predict_facility_demand(db, f, horizon_hours=4)
        next_hr_occ = pred["forecast"][1]["predicted_occupancy_pct"] if len(pred["forecast"]) > 1 else occ_rate
        dist_km = haversine_km(user_lat, user_lng, f.latitude, f.longitude)

        score, reason, breakdown = score_facility_for_user(
            facility=f,
            available_slots=avail,
            occupancy_rate=occ_rate,
            predicted_next_hr_occ=next_hr_occ,
            median_rate=median_rate,
            distance_km=dist_km,
            user=current_user,
            past_facility_ids=past_ids,
            vehicle_type=vehicle_type,
        )

        ranked.append(
            {
                "facility_id": f.id,
                "name": f.name,
                "zone": f.zone,
                "city": f.city,
                "facility_type": f.facility_type,
                "image_url": f.image_url,
                "current_hourly_rate": f.current_hourly_rate,
                "available_slots": avail,
                "total_slots": total,
                "occupancy_rate": occ_rate,
                "predicted_next_hour_occupancy": next_hr_occ,
                "demand_level": classify_demand_level(next_hr_occ),
                "distance_km": dist_km,
                "rating": f.rating,
                "amenities": f.amenities or [],
                "ai_match_score": score,
                "explainable_reason": reason,
                "score_breakdown": breakdown,
                "peak_hour_label": pred["peak_hour_label"],
                "availability_disclaimer": "Simulated availability & synthetic demand forecast",
            }
        )

    ranked.sort(key=lambda x: x["ai_match_score"], reverse=True)
    return {
        "engine": get_ai_engine_status(),
        "personalized_for": current_user.full_name if current_user else "Guest Driver",
        "vehicle_profile": vehicle_type or (current_user.vehicle_type if current_user else "4W"),
        "recommendations": ranked[:limit],
    }


@router.get("/pricing-recommendations")
def pricing_recommendations(db: Session = Depends(get_db)):
    recs = generate_pricing_recommendations(db)
    total_daily_gain = round(sum(r["projected_daily_gain_inr"] for r in recs if r["projected_daily_gain_inr"] > 0), 0)
    actionable_count = sum(1 for r in recs if r["is_actionable"])
    return {
        "engine": get_ai_engine_status(),
        "summary": {
            "actionable_facilities": actionable_count,
            "total_facilities": len(recs),
            "projected_total_daily_gain_inr": total_daily_gain,
            "projected_monthly_gain_inr": round(total_daily_gain * 30, 0),
        },
        "recommendations": recs,
        "disclaimer": "Pricing projections derived from synthetic historical demand and elasticity modeling.",
    }


@router.get("/peak-periods")
def identify_peak_periods(db: Session = Depends(get_db)):
    facilities = db.execute(select(ParkingFacility).order_by(ParkingFacility.id)).scalars().all()
    results = []
    for f in facilities:
        pred = predict_facility_demand(db, f, horizon_hours=24)
        results.append(
            {
                "facility_id": f.id,
                "facility_name": f.name,
                "zone": f.zone,
                "facility_type": f.facility_type,
                "peak_occupancy_pct": pred["peak_occupancy_pct"],
                "peak_hour_label": pred["peak_hour_label"],
                "best_off_peak_label": pred["best_off_peak_label"],
                "peak_windows": pred["peak_windows"],
            }
        )
    results.sort(key=lambda x: x["peak_occupancy_pct"], reverse=True)
    return {
        "periods": results,
        "disclaimer": "Peak windows forecasted from synthetic occupancy history.",
    }


@router.post("/assistant")
def ai_assistant(
    payload: AiAssistantRequest,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    return ask_parkiq_ai(
        db=db,
        prompt=payload.prompt,
        role_context=payload.role_context,
        user=current_user,
        facility_id=payload.facility_id,
    )
