from datetime import datetime, timedelta, timezone

import pandas as pd
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import require_roles
from app.database import get_db
from app.models import (
    Booking,
    OccupancySnapshot,
    ParkingFacility,
    ParkingSlot,
    PricingAuditLog,
    User,
)
from app.schemas import ApplyPricingRequest, SlotCreate, SlotOut, SlotStatusUpdate
from app.services.ai_engine import classify_demand_level, predict_facility_demand

router = APIRouter(prefix="/api/operator", tags=["Operator Dashboard"])


@router.get("/overview")
def operator_overview(
    current_user: User = Depends(require_roles("operator", "admin")),
    db: Session = Depends(get_db),
):
    facilities = db.execute(select(ParkingFacility).order_by(ParkingFacility.id)).scalars().all()
    slot_counts = db.execute(
        select(ParkingSlot.status, func.count(ParkingSlot.id)).group_by(ParkingSlot.status)
    ).all()
    smap = {st: int(cnt) for st, cnt in slot_counts}

    total_slots = sum(smap.values()) or 1
    occupied_slots = smap.get("occupied", 0)
    reserved_slots = smap.get("reserved", 0)
    available_slots = smap.get("available", 0)
    maintenance_slots = smap.get("maintenance", 0)
    live_occ_pct = round(((occupied_slots + reserved_slots) / total_slots) * 100.0, 1)

    now = datetime.now(timezone.utc)
    cutoff_30d = now - timedelta(days=30)
    cutoff_24h = now - timedelta(hours=24)

    bookings_30d = db.execute(
        select(Booking).where(Booking.created_at >= cutoff_30d, Booking.status != "cancelled")
    ).scalars().all()
    bookings_24h = [b for b in bookings_30d if b.created_at >= cutoff_24h]

    revenue_30d = round(sum(b.total_amount for b in bookings_30d), 2)
    revenue_24h = round(sum(b.total_amount for b in bookings_24h), 2)
    active_bookings = db.scalar(
        select(func.count(Booking.id)).where(Booking.status.in_(["confirmed", "active"]))
    ) or 0

    # Per-facility live simulated breakdown
    locations = []
    for f in facilities:
        f_slots = db.execute(
            select(ParkingSlot.status, func.count(ParkingSlot.id))
            .where(ParkingSlot.facility_id == f.id)
            .group_by(ParkingSlot.status)
        ).all()
        fs = {st: int(c) for st, c in f_slots}
        ftot = sum(fs.values()) or f.total_slots or 1
        f_occ = fs.get("occupied", 0) + fs.get("reserved", 0)
        f_occ_pct = round((f_occ / ftot) * 100.0, 1)
        f_bookings = [b for b in bookings_30d if b.facility_id == f.id]
        f_rev = round(sum(b.total_amount for b in f_bookings), 2)

        pred = predict_facility_demand(db, f, horizon_hours=24)
        locations.append(
            {
                "facility_id": f.id,
                "name": f.name,
                "city": f.city,
                "zone": f.zone,
                "facility_type": f.facility_type,
                "total_slots": ftot,
                "available_slots": fs.get("available", 0),
                "occupied_slots": fs.get("occupied", 0),
                "reserved_slots": fs.get("reserved", 0),
                "maintenance_slots": fs.get("maintenance", 0),
                "occupancy_pct": f_occ_pct,
                "demand_level": classify_demand_level(f_occ_pct),
                "base_hourly_rate": f.base_hourly_rate,
                "current_hourly_rate": f.current_hourly_rate,
                "dynamic_pricing_enabled": f.dynamic_pricing_enabled,
                "bookings_30d": len(f_bookings),
                "revenue_30d": f_rev,
                "revenue_per_slot": round(f_rev / ftot, 2),
                "peak_hour_label": pred["peak_hour_label"],
                "peak_occupancy_pct": pred["peak_occupancy_pct"],
            }
        )

    return {
        "disclaimer": "Live occupancy metrics reflect ParkIQ's simulated facility telemetry backed by PostgreSQL.",
        "summary": {
            "total_facilities": len(facilities),
            "total_slots": total_slots,
            "available_slots": available_slots,
            "occupied_slots": occupied_slots,
            "reserved_slots": reserved_slots,
            "maintenance_slots": maintenance_slots,
            "occupancy_rate_pct": live_occ_pct,
            "active_bookings": int(active_bookings),
            "revenue_24h": revenue_24h,
            "revenue_30d": revenue_30d,
            "bookings_30d": len(bookings_30d),
            "avg_rev_per_slot_30d": round(revenue_30d / total_slots, 2),
        },
        "locations": locations,
    }


@router.get("/trends")
def operator_trends(
    days: int = Query(default=14, ge=7, le=30),
    facility_id: int | None = Query(default=None),
    current_user: User = Depends(require_roles("operator", "admin")),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=days)

    b_query = select(Booking.created_at, Booking.total_amount, Booking.status, Booking.duration_hours).where(
        Booking.created_at >= cutoff
    )
    o_query = select(
        OccupancySnapshot.recorded_at,
        OccupancySnapshot.occupancy_rate,
        OccupancySnapshot.hourly_revenue,
    ).where(OccupancySnapshot.recorded_at >= cutoff)

    if facility_id is not None:
        b_query = b_query.where(Booking.facility_id == facility_id)
        o_query = o_query.where(OccupancySnapshot.facility_id == facility_id)

    b_rows = db.execute(b_query).all()
    o_rows = db.execute(o_query).all()

    bdf = pd.DataFrame(b_rows, columns=["created_at", "total_amount", "status", "duration_hours"])
    odf = pd.DataFrame(o_rows, columns=["recorded_at", "occupancy_rate", "hourly_revenue"])

    if not bdf.empty:
        bdf["date"] = pd.to_datetime(bdf["created_at"], utc=True).dt.date
    if not odf.empty:
        odf["date"] = pd.to_datetime(odf["recorded_at"], utc=True).dt.date

    daily = []
    for i in range(days - 1, -1, -1):
        d = (now - timedelta(days=i)).date()
        if not bdf.empty:
            day_b = bdf[(bdf["date"] == d) & (bdf["status"] != "cancelled")]
            day_c = bdf[(bdf["date"] == d) & (bdf["status"] == "cancelled")]
            rev = round(float(day_b["total_amount"].sum()), 2)
            cnt = int(len(day_b))
            canc = int(len(day_c))
        else:
            rev, cnt, canc = 0.0, 0, 0

        if not odf.empty:
            day_o = odf[odf["date"] == d]
            avg_occ = round(float(day_o["occupancy_rate"].mean()), 1) if not day_o.empty else 0.0
        else:
            avg_occ = 0.0

        daily.append(
            {
                "date": d.isoformat(),
                "label": d.strftime("%d %b"),
                "revenue": rev,
                "bookings": cnt,
                "cancellations": canc,
                "avg_occupancy_pct": avg_occ,
            }
        )

    return {"days": days, "facility_id": facility_id, "series": daily}


@router.get("/peak-heatmap")
def operator_peak_heatmap(
    facility_id: int | None = Query(default=None),
    current_user: User = Depends(require_roles("operator", "admin")),
    db: Session = Depends(get_db),
):
    q = select(
        OccupancySnapshot.day_of_week,
        OccupancySnapshot.hour_of_day,
        func.avg(OccupancySnapshot.occupancy_rate),
    )
    if facility_id is not None:
        q = q.where(OccupancySnapshot.facility_id == facility_id)
    rows = db.execute(q.group_by(OccupancySnapshot.day_of_week, OccupancySnapshot.hour_of_day)).all()

    day_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    matrix: dict[tuple[int, int], float] = {(int(d), int(h)): round(float(val), 1) for d, h, val in rows}

    heatmap = []
    hourly_avg = {h: [] for h in range(24)}
    for d_idx, d_name in enumerate(day_names):
        hours = []
        for h in range(24):
            val = matrix.get((d_idx, h), 0.0)
            hours.append({"hour": h, "occupancy_pct": val})
            hourly_avg[h].append(val)
        heatmap.append({"day": d_name, "day_index": d_idx, "hours": hours})

    hourly_profile = [
        {
            "hour": h,
            "label": f"{h:02d}:00",
            "avg_occupancy_pct": round(sum(vals) / max(len(vals), 1), 1),
        }
        for h, vals in hourly_avg.items()
    ]
    top_peaks = sorted(hourly_profile, key=lambda x: x["avg_occupancy_pct"], reverse=True)[:4]

    return {
        "facility_id": facility_id,
        "heatmap": heatmap,
        "hourly_profile": hourly_profile,
        "top_peak_hours": top_peaks,
        "disclaimer": "Aggregated from synthetic 14-day hourly occupancy snapshots.",
    }


@router.get("/facilities/{facility_id}/slots", response_model=list[SlotOut])
def get_facility_slots(
    facility_id: int,
    current_user: User = Depends(require_roles("operator", "admin")),
    db: Session = Depends(get_db),
):
    facility = db.get(ParkingFacility, facility_id)
    if not facility:
        raise HTTPException(status_code=404, detail="Facility not found.")
    slots = (
        db.execute(
            select(ParkingSlot)
            .where(ParkingSlot.facility_id == facility_id)
            .order_by(ParkingSlot.floor, ParkingSlot.slot_code)
        )
        .scalars()
        .all()
    )
    return [SlotOut.model_validate(s) for s in slots]


@router.post("/facilities/{facility_id}/slots", response_model=SlotOut, status_code=status.HTTP_201_CREATED)
def add_facility_slot(
    facility_id: int,
    payload: SlotCreate,
    current_user: User = Depends(require_roles("operator", "admin")),
    db: Session = Depends(get_db),
):
    facility = db.get(ParkingFacility, facility_id)
    if not facility:
        raise HTTPException(status_code=404, detail="Facility not found.")

    dup = db.scalar(
        select(ParkingSlot).where(
            ParkingSlot.facility_id == facility_id,
            ParkingSlot.slot_code == payload.slot_code.upper().strip(),
        )
    )
    if dup:
        raise HTTPException(status_code=409, detail=f"Slot {payload.slot_code} already exists in this facility.")

    slot = ParkingSlot(
        facility_id=facility_id,
        slot_code=payload.slot_code.upper().strip(),
        floor=payload.floor,
        zone_label=payload.zone_label,
        slot_type=payload.slot_type,
        status="available",
        price_multiplier=payload.price_multiplier,
    )
    db.add(slot)
    facility.total_slots += 1
    db.commit()
    db.refresh(slot)
    return SlotOut.model_validate(slot)


@router.patch("/slots/{slot_id}", response_model=SlotOut)
def update_slot_status(
    slot_id: int,
    payload: SlotStatusUpdate,
    current_user: User = Depends(require_roles("operator", "admin")),
    db: Session = Depends(get_db),
):
    slot = db.get(ParkingSlot, slot_id)
    if not slot:
        raise HTTPException(status_code=404, detail="Parking slot not found.")
    slot.status = payload.status
    slot.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(slot)
    return SlotOut.model_validate(slot)


@router.post("/pricing/apply")
def apply_facility_pricing(
    payload: ApplyPricingRequest,
    current_user: User = Depends(require_roles("operator", "admin")),
    db: Session = Depends(get_db),
):
    facility = db.get(ParkingFacility, payload.facility_id)
    if not facility:
        raise HTTPException(status_code=404, detail="Facility not found.")
    if payload.new_rate < facility.min_hourly_rate or payload.new_rate > facility.max_hourly_rate:
        raise HTTPException(
            status_code=400,
            detail=f"Rate must stay within fairness guardrail bounds: ₹{int(facility.min_hourly_rate)} – ₹{int(facility.max_hourly_rate)}/hr.",
        )

    prev = facility.current_hourly_rate
    facility.current_hourly_rate = payload.new_rate
    facility.dynamic_pricing_enabled = payload.source == "ai_recommendation"

    log = PricingAuditLog(
        facility_id=facility.id,
        changed_by_user_id=current_user.id,
        previous_rate=prev,
        new_rate=payload.new_rate,
        source=payload.source,
        rationale=payload.rationale,
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    return {
        "facility_id": facility.id,
        "facility_name": facility.name,
        "previous_rate": prev,
        "new_rate": facility.current_hourly_rate,
        "dynamic_pricing_enabled": facility.dynamic_pricing_enabled,
        "audit_log_id": log.id,
        "updated_at": log.created_at.isoformat(),
    }


@router.get("/pricing/logs")
def get_pricing_logs(
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles("operator", "admin")),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(PricingAuditLog, ParkingFacility.name, User.full_name)
        .join(ParkingFacility, PricingAuditLog.facility_id == ParkingFacility.id)
        .outerjoin(User, PricingAuditLog.changed_by_user_id == User.id)
        .order_by(PricingAuditLog.created_at.desc())
        .limit(limit)
    ).all()
    return [
        {
            "id": log.id,
            "facility_id": log.facility_id,
            "facility_name": fname,
            "changed_by": uname or "System",
            "previous_rate": log.previous_rate,
            "new_rate": log.new_rate,
            "source": log.source,
            "rationale": log.rationale,
            "created_at": log.created_at.isoformat(),
        }
        for log, fname, uname in rows
    ]
