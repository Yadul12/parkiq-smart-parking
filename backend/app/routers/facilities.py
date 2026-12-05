import random
from datetime import datetime, timezone

import numpy as np
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import get_optional_user
from app.database import get_db
from app.models import Booking, ParkingFacility, ParkingSlot, User
from app.schemas import FacilityDetail, FacilitySummary, SlotOut
from app.services.ai_engine import (
    classify_demand_level,
    haversine_km,
    predict_facility_demand,
    score_facility_for_user,
)

router = APIRouter(prefix="/api/facilities", tags=["Facilities"])


def _build_facility_summary(
    db: Session,
    facility: ParkingFacility,
    median_rate: float,
    user: User | None,
    past_facility_ids: set[int],
    user_lat: float | None,
    user_lng: float | None,
    vehicle_type: str | None = None,
) -> FacilitySummary:
    counts_rows = db.execute(
        select(ParkingSlot.status, func.count(ParkingSlot.id))
        .where(ParkingSlot.facility_id == facility.id)
        .group_by(ParkingSlot.status)
    ).all()
    counts = {"available": 0, "occupied": 0, "reserved": 0, "maintenance": 0}
    for st, cnt in counts_rows:
        counts[st] = int(cnt)

    total = max(facility.total_slots, sum(counts.values()), 1)
    occ_rate = round(((counts["occupied"] + counts["reserved"]) / total) * 100.0, 1)

    pred = predict_facility_demand(db, facility, horizon_hours=3)
    next_hr_occ = pred["forecast"][1]["predicted_occupancy_pct"] if len(pred["forecast"]) > 1 else occ_rate

    dist_km = None
    if user_lat is not None and user_lng is not None:
        dist_km = haversine_km(user_lat, user_lng, facility.latitude, facility.longitude)

    ai_score, ai_reason, _ = score_facility_for_user(
        facility=facility,
        available_slots=counts["available"],
        occupancy_rate=occ_rate,
        predicted_next_hr_occ=next_hr_occ,
        median_rate=median_rate,
        distance_km=dist_km,
        user=user,
        past_facility_ids=past_facility_ids,
        vehicle_type=vehicle_type,
    )

    return FacilitySummary(
        id=facility.id,
        slug=facility.slug,
        name=facility.name,
        city=facility.city,
        zone=facility.zone,
        address=facility.address,
        facility_type=facility.facility_type,
        latitude=facility.latitude,
        longitude=facility.longitude,
        description=facility.description,
        image_url=facility.image_url,
        gallery_urls=facility.gallery_urls or [facility.image_url],
        amenities=facility.amenities or [],
        base_hourly_rate=facility.base_hourly_rate,
        current_hourly_rate=facility.current_hourly_rate,
        min_hourly_rate=facility.min_hourly_rate,
        max_hourly_rate=facility.max_hourly_rate,
        dynamic_pricing_enabled=facility.dynamic_pricing_enabled,
        rating=facility.rating,
        review_count=facility.review_count,
        operating_hours=facility.operating_hours,
        total_slots=total,
        available_slots=counts["available"],
        occupied_slots=counts["occupied"],
        reserved_slots=counts["reserved"],
        maintenance_slots=counts["maintenance"],
        occupancy_rate=occ_rate,
        distance_km=dist_km,
        demand_level=classify_demand_level(occ_rate),
        predicted_next_hour_occupancy=next_hr_occ,
        ai_match_score=ai_score,
        ai_reason=ai_reason,
        is_synthetic=facility.is_synthetic,
    )


@router.get("", response_model=list[FacilitySummary])
def list_facilities(
    q: str | None = Query(default=None, description="Search by facility name, zone, or city"),
    city: str | None = Query(default=None),
    facility_type: str | None = Query(default=None),
    max_price: float | None = Query(default=None, ge=10),
    max_distance_km: float | None = Query(default=None, ge=1),
    amenity: str | None = Query(default=None),
    vehicle_type: str | None = Query(default=None),
    user_lat: float | None = Query(default=28.4950),
    user_lng: float | None = Query(default=77.0895),
    sort_by: str = Query(
        default="ai_recommended",
        pattern="^(ai_recommended|price_asc|price_desc|distance|availability|rating)$",
    ),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    facilities = db.execute(select(ParkingFacility).order_by(ParkingFacility.id)).scalars().all()
    if not facilities:
        return []

    median_rate = float(np.median([f.current_hourly_rate for f in facilities]))

    past_ids: set[int] = set()
    if current_user:
        past_rows = db.execute(
            select(Booking.facility_id)
            .where(Booking.user_id == current_user.id, Booking.status != "cancelled")
            .distinct()
        ).scalars().all()
        past_ids = set(past_rows)

    results: list[FacilitySummary] = []
    q_lower = q.strip().lower() if q else None

    for f in facilities:
        if q_lower:
            haystack = f"{f.name} {f.city} {f.zone} {f.address} {' '.join(f.amenities or [])}".lower()
            if q_lower not in haystack:
                continue
        if city and city.lower() != "all" and f.city.lower() != city.lower():
            continue
        if facility_type and facility_type != "all" and f.facility_type != facility_type:
            continue
        if max_price is not None and f.current_hourly_rate > max_price:
            continue
        if amenity and amenity != "all" and amenity not in (f.amenities or []):
            continue

        summary = _build_facility_summary(
            db=db,
            facility=f,
            median_rate=median_rate,
            user=current_user,
            past_facility_ids=past_ids,
            user_lat=user_lat,
            user_lng=user_lng,
            vehicle_type=vehicle_type,
        )

        if max_distance_km is not None and summary.distance_km is not None and summary.distance_km > max_distance_km:
            continue

        results.append(summary)

    if sort_by == "ai_recommended":
        results.sort(key=lambda x: x.ai_match_score or 0.0, reverse=True)
    elif sort_by == "price_asc":
        results.sort(key=lambda x: x.current_hourly_rate)
    elif sort_by == "price_desc":
        results.sort(key=lambda x: x.current_hourly_rate, reverse=True)
    elif sort_by == "distance":
        results.sort(key=lambda x: x.distance_km if x.distance_km is not None else 999.0)
    elif sort_by == "availability":
        results.sort(key=lambda x: x.available_slots, reverse=True)
    elif sort_by == "rating":
        results.sort(key=lambda x: x.rating, reverse=True)

    return results


@router.get("/{facility_id}", response_model=FacilityDetail)
def get_facility_detail(
    facility_id: int,
    user_lat: float | None = Query(default=28.4950),
    user_lng: float | None = Query(default=77.0895),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    facility = db.get(ParkingFacility, facility_id)
    if not facility:
        raise HTTPException(status_code=404, detail="Parking facility not found.")

    all_rates = db.execute(select(ParkingFacility.current_hourly_rate)).scalars().all()
    median_rate = float(np.median(all_rates)) if all_rates else facility.current_hourly_rate

    past_ids: set[int] = set()
    if current_user:
        past_ids = set(
            db.execute(
                select(Booking.facility_id)
                .where(Booking.user_id == current_user.id, Booking.status != "cancelled")
                .distinct()
            ).scalars().all()
        )

    summary = _build_facility_summary(
        db=db,
        facility=facility,
        median_rate=median_rate,
        user=current_user,
        past_facility_ids=past_ids,
        user_lat=user_lat,
        user_lng=user_lng,
    )
    slots = (
        db.execute(
            select(ParkingSlot)
            .where(ParkingSlot.facility_id == facility_id)
            .order_by(ParkingSlot.floor, ParkingSlot.slot_code)
        )
        .scalars()
        .all()
    )
    return FacilityDetail(
        **summary.model_dump(),
        slots=[SlotOut.model_validate(s) for s in slots],
    )


@router.post("/simulate-pulse")
def simulate_availability_pulse(db: Session = Depends(get_db)):
    """
    Simulates a realistic arrival/departure telemetry tick across parking facilities.
    Always explicitly labeled as simulated telemetry — never live IoT sensor data.
    """
    facilities = db.execute(select(ParkingFacility)).scalars().all()
    changes = 0
    for fac in facilities:
        mutable_slots = (
            db.execute(
                select(ParkingSlot).where(
                    ParkingSlot.facility_id == fac.id,
                    ParkingSlot.status.in_(["available", "occupied"]),
                )
            )
            .scalars()
            .all()
        )
        if not mutable_slots:
            continue
        sample_k = min(len(mutable_slots), random.randint(1, 3))
        for slot in random.sample(mutable_slots, sample_k):
            slot.status = "occupied" if slot.status == "available" else "available"
            slot.updated_at = datetime.now(timezone.utc)
            changes += 1

    db.commit()
    return {
        "updated_slots": changes,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "disclaimer": "Simulated availability pulse generated from synthetic traffic model.",
    }
