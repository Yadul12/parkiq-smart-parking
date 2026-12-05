from datetime import datetime, timedelta, timezone
from typing import Any

import numpy as np
import pandas as pd
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    AnalyticsEvent,
    Booking,
    OccupancySnapshot,
    ParkingFacility,
    ParkingSlot,
    Transaction,
    User,
)


FUNNEL_STAGES = [
    ("search_initiated", "Search Initiated"),
    ("parking_location_viewed", "Location Viewed"),
    ("booking_initiated", "Booking Initiated"),
    ("booking_completed", "Booking Completed"),
    ("payment_completed", "Payment Completed"),
]


def compute_product_analytics(db: Session, days: int = 30) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=days)

    # Fetch tables into Pandas DataFrames for genuine Pandas + SQL analytics
    events_rows = db.execute(
        select(
            AnalyticsEvent.id,
            AnalyticsEvent.event_name,
            AnalyticsEvent.user_id,
            AnalyticsEvent.session_id,
            AnalyticsEvent.facility_id,
            AnalyticsEvent.booking_id,
            AnalyticsEvent.created_at,
            AnalyticsEvent.is_synthetic,
        ).where(AnalyticsEvent.created_at >= cutoff)
    ).all()

    bookings_rows = db.execute(
        select(
            Booking.id,
            Booking.user_id,
            Booking.facility_id,
            Booking.total_amount,
            Booking.duration_hours,
            Booking.status,
            Booking.is_repeat_booking,
            Booking.created_at,
            Booking.is_synthetic,
        ).where(Booking.created_at >= cutoff)
    ).all()

    all_bookings_rows = db.execute(
        select(
            Booking.id,
            Booking.user_id,
            Booking.facility_id,
            Booking.total_amount,
            Booking.status,
            Booking.is_repeat_booking,
            Booking.created_at,
        )
    ).all()

    users_rows = db.execute(
        select(User.id, User.role, User.created_at, User.is_synthetic)
    ).all()

    facilities = db.execute(select(ParkingFacility)).scalars().all()
    total_slots = sum(f.total_slots for f in facilities) or 1

    slots_status = db.execute(
        select(ParkingSlot.status, func.count(ParkingSlot.id)).group_by(ParkingSlot.status)
    ).all()
    slot_map = {s: c for s, c in slots_status}
    occupied_now = slot_map.get("occupied", 0) + slot_map.get("reserved", 0)
    current_occupancy_rate = round((occupied_now / total_slots) * 100.0, 1)

    events_df = pd.DataFrame(
        events_rows,
        columns=["id", "event_name", "user_id", "session_id", "facility_id", "booking_id", "created_at", "is_synthetic"],
    )
    bookings_df = pd.DataFrame(
        bookings_rows,
        columns=["id", "user_id", "facility_id", "total_amount", "duration_hours", "status", "is_repeat_booking", "created_at", "is_synthetic"],
    )
    all_bookings_df = pd.DataFrame(
        all_bookings_rows,
        columns=["id", "user_id", "facility_id", "total_amount", "status", "is_repeat_booking", "created_at"],
    )
    users_df = pd.DataFrame(users_rows, columns=["id", "role", "created_at", "is_synthetic"])

    # --- 1. Acquisition-to-Booking Funnel ---
    funnel = []
    top_count = 0
    prev_count = 0
    if not events_df.empty:
        for idx, (event_key, label) in enumerate(FUNNEL_STAGES):
            sub = events_df[events_df["event_name"] == event_key]
            unique_sessions = int(sub["session_id"].nunique())
            total_events = int(len(sub))
            if idx == 0:
                top_count = max(unique_sessions, 1)
                step_conv = 100.0
                drop_off = 0.0
            else:
                step_conv = round((unique_sessions / max(prev_count, 1)) * 100.0, 1)
                drop_off = round(max(0.0, 100.0 - step_conv), 1)
            overall_conv = round((unique_sessions / top_count) * 100.0, 1)
            funnel.append(
                {
                    "stage_key": event_key,
                    "label": label,
                    "unique_sessions": unique_sessions,
                    "total_events": total_events,
                    "step_conversion_pct": step_conv,
                    "overall_conversion_pct": overall_conv,
                    "drop_off_pct": drop_off,
                }
            )
            prev_count = max(unique_sessions, 1)
    else:
        for event_key, label in FUNNEL_STAGES:
            funnel.append(
                {
                    "stage_key": event_key,
                    "label": label,
                    "unique_sessions": 0,
                    "total_events": 0,
                    "step_conversion_pct": 0.0,
                    "overall_conversion_pct": 0.0,
                    "drop_off_pct": 0.0,
                }
            )

    overall_conversion_rate = funnel[-1]["overall_conversion_pct"] if funnel else 0.0

    # --- 2. DAU / WAU & Stickiness Time Series ---
    dau_wau_series = []
    if not events_df.empty:
        ev = events_df.dropna(subset=["user_id"]).copy()
        ev["date"] = pd.to_datetime(ev["created_at"], utc=True).dt.date
        date_range = [ (now - timedelta(days=i)).date() for i in range(days - 1, -1, -1) ]
        for d in date_range:
            day_users = set(ev.loc[ev["date"] == d, "user_id"].tolist())
            week_start = d - timedelta(days=6)
            week_users = set(ev.loc[(ev["date"] >= week_start) & (ev["date"] <= d), "user_id"].tolist())
            dau = len(day_users)
            wau = len(week_users)
            stickiness = round((dau / wau) * 100.0, 1) if wau > 0 else 0.0
            dau_wau_series.append(
                {
                    "date": d.isoformat(),
                    "label": d.strftime("%d %b"),
                    "dau": dau,
                    "wau": wau,
                    "stickiness_pct": stickiness,
                }
            )

    latest_dau = dau_wau_series[-1]["dau"] if dau_wau_series else 0
    latest_wau = dau_wau_series[-1]["wau"] if dau_wau_series else 0
    avg_dau = round(float(np.mean([p["dau"] for p in dau_wau_series])), 1) if dau_wau_series else 0.0
    stickiness_ratio = round((latest_dau / latest_wau) * 100.0, 1) if latest_wau > 0 else 0.0

    # --- 3. Weekly Retention Cohorts (Behavioral: Cohort = First Valid Booking Week) ---
    cohorts = []
    if not all_bookings_df.empty:
        act = all_bookings_df[all_bookings_df["status"] != "cancelled"].copy()
        if not act.empty:
            act["event_dt"] = pd.to_datetime(act["created_at"], utc=True).dt.tz_localize(None)
            act["activity_week"] = act["event_dt"].dt.to_period("W").apply(lambda r: r.start_time)

            first_week = act.groupby("user_id")["activity_week"].min().rename("cohort_week")
            merged = act.merge(first_week, on="user_id", how="inner")
            merged["week_index"] = ((merged["activity_week"] - merged["cohort_week"]).dt.days // 7).clip(lower=0)

            cohort_sizes = merged.groupby("cohort_week")["user_id"].nunique()
            recent_cohorts = sorted(cohort_sizes.index.tolist())[-6:]
            latest_week = merged["activity_week"].max()

            for cw in recent_cohorts:
                size = int(cohort_sizes.loc[cw])
                if size == 0:
                    continue
                cw_data = merged[merged["cohort_week"] == cw]
                retention_weeks = []
                max_possible_week = min(5, max(0, (latest_week - cw).days // 7))
                for w in range(6):
                    if w > max_possible_week:
                        retention_weeks.append(None)
                    elif w == 0:
                        retention_weeks.append(100.0)
                    else:
                        active_wn = int(cw_data[cw_data["week_index"] == w]["user_id"].nunique())
                        retention_weeks.append(round((active_wn / size) * 100.0, 1))
                cohorts.append(
                    {
                        "cohort_label": cw.strftime("Wk of %d %b"),
                        "cohort_size": size,
                        "weeks": retention_weeks,
                    }
                )

    # --- 4. Core Business & Unit Economics KPIs ---
    total_bookings = int(len(bookings_df))
    cancelled_bookings = int((bookings_df["status"] == "cancelled").sum()) if not bookings_df.empty else 0
    valid_bookings = bookings_df[bookings_df["status"] != "cancelled"] if not bookings_df.empty else bookings_df

    gbv = round(float(valid_bookings["total_amount"].sum()), 2) if not valid_bookings.empty else 0.0
    abv = round(float(valid_bookings["total_amount"].mean()), 2) if not valid_bookings.empty else 0.0
    cancellation_rate = round((cancelled_bookings / max(total_bookings, 1)) * 100.0, 1)
    repeat_count = int(valid_bookings["is_repeat_booking"].sum()) if not valid_bookings.empty else 0
    repeat_booking_rate = round((repeat_count / max(len(valid_bookings), 1)) * 100.0, 1)
    revenue_per_slot = round(gbv / total_slots, 2)

    # --- 5. Daily Revenue & Booking Trend ---
    revenue_trend = []
    if not bookings_df.empty:
        bdf = bookings_df.copy()
        bdf["date"] = pd.to_datetime(bdf["created_at"], utc=True).dt.date
        date_range = [(now - timedelta(days=i)).date() for i in range(days - 1, -1, -1)]
        for d in date_range:
            day_all = bdf[bdf["date"] == d]
            day_valid = day_all[day_all["status"] != "cancelled"]
            day_cancel = day_all[day_all["status"] == "cancelled"]
            revenue_trend.append(
                {
                    "date": d.isoformat(),
                    "label": d.strftime("%d %b"),
                    "revenue": round(float(day_valid["total_amount"].sum()), 2),
                    "bookings": int(len(day_valid)),
                    "cancellations": int(len(day_cancel)),
                    "abv": round(float(day_valid["total_amount"].mean()), 2) if len(day_valid) > 0 else 0.0,
                }
            )

    # --- 6. Event Volume Breakdown ---
    event_breakdown = []
    if not events_df.empty:
        counts = events_df["event_name"].value_counts().to_dict()
        for ename, cnt in counts.items():
            event_breakdown.append({"event_name": ename, "count": int(cnt)})

    # --- 7. Location-wise Performance Comparison ---
    occ_rows = db.execute(
        select(
            OccupancySnapshot.facility_id,
            func.avg(OccupancySnapshot.occupancy_rate),
            func.sum(OccupancySnapshot.hourly_revenue),
        )
        .where(OccupancySnapshot.recorded_at >= cutoff)
        .group_by(OccupancySnapshot.facility_id)
    ).all()
    occ_by_fac = {fid: (float(avg_occ or 0), float(rev or 0)) for fid, avg_occ, rev in occ_rows}

    location_performance = []
    for f in facilities:
        f_bookings = bookings_df[bookings_df["facility_id"] == f.id] if not bookings_df.empty else pd.DataFrame()
        f_valid = f_bookings[f_bookings["status"] != "cancelled"] if not f_bookings.empty else pd.DataFrame()
        f_cancelled = int((f_bookings["status"] == "cancelled").sum()) if not f_bookings.empty else 0
        f_gbv = round(float(f_valid["total_amount"].sum()), 2) if not f_valid.empty else 0.0
        avg_occ, _ = occ_by_fac.get(f.id, (current_occupancy_rate, 0.0))
        f_repeat = int(f_valid["is_repeat_booking"].sum()) if not f_valid.empty else 0

        location_performance.append(
            {
                "facility_id": f.id,
                "name": f.name,
                "city": f.city,
                "zone": f.zone,
                "facility_type": f.facility_type,
                "total_slots": f.total_slots,
                "current_rate": f.current_hourly_rate,
                "base_rate": f.base_hourly_rate,
                "bookings": int(len(f_valid)),
                "cancellations": f_cancelled,
                "cancellation_rate_pct": round((f_cancelled / max(len(f_bookings), 1)) * 100.0, 1),
                "repeat_rate_pct": round((f_repeat / max(len(f_valid), 1)) * 100.0, 1),
                "gbv": f_gbv,
                "abv": round(f_gbv / max(len(f_valid), 1), 2),
                "revenue_per_slot": round(f_gbv / max(f.total_slots, 1), 2),
                "avg_occupancy_pct": round(avg_occ, 1),
            }
        )
    location_performance.sort(key=lambda x: x["gbv"], reverse=True)

    return {
        "window_days": days,
        "synthetic_data_notice": "Includes seeded synthetic baseline activity combined with live user interactions recorded in PostgreSQL.",
        "kpis": {
            "total_users": int(len(users_df)),
            "customer_users": int((users_df["role"] == "customer").sum()) if not users_df.empty else 0,
            "total_bookings": total_bookings,
            "completed_bookings": int(len(valid_bookings)),
            "gross_booking_value": gbv,
            "average_booking_value": abv,
            "revenue_per_slot": revenue_per_slot,
            "overall_conversion_rate_pct": overall_conversion_rate,
            "cancellation_rate_pct": cancellation_rate,
            "repeat_booking_rate_pct": repeat_booking_rate,
            "current_occupancy_rate_pct": current_occupancy_rate,
            "dau": latest_dau,
            "avg_dau": avg_dau,
            "wau": latest_wau,
            "stickiness_pct": stickiness_ratio,
            "total_slots": total_slots,
            "total_facilities": len(facilities),
        },
        "funnel": funnel,
        "dau_wau_series": dau_wau_series,
        "retention_cohorts": cohorts,
        "revenue_trend": revenue_trend,
        "event_breakdown": event_breakdown,
        "location_performance": location_performance,
    }
