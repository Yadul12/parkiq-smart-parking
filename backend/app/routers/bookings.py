import json
import random
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.database import get_db
from app.models import (
    AnalyticsEvent,
    Booking,
    ParkingFacility,
    ParkingSlot,
    Transaction,
    User,
)
from app.schemas import BookingCancelRequest, BookingCreate, BookingOut

router = APIRouter(prefix="/api/bookings", tags=["Bookings"])

PROMO_DISCOUNTS = {
    "PARKIQ10": 0.10,
    "EVGREEN15": 0.15,
    "PARKPLUS20": 0.20,
}


def _serialize_booking(b: Booking) -> BookingOut:
    return BookingOut(
        id=b.id,
        booking_code=b.booking_code,
        user_id=b.user_id,
        facility_id=b.facility_id,
        facility_name=b.facility.name if b.facility else "Unknown Facility",
        facility_zone=b.facility.zone if b.facility else "",
        facility_address=b.facility.address if b.facility else "",
        facility_image=b.facility.image_url if b.facility else "/images/cyberhub-deck.jpg",
        slot_id=b.slot_id,
        slot_code=b.slot.slot_code if b.slot else None,
        slot_floor=b.slot.floor if b.slot else None,
        slot_type=b.slot.slot_type if b.slot else None,
        vehicle_number=b.vehicle_number,
        vehicle_type=b.vehicle_type,
        start_time=b.start_time,
        end_time=b.end_time,
        duration_hours=b.duration_hours,
        hourly_rate_applied=b.hourly_rate_applied,
        subtotal_amount=b.subtotal_amount,
        platform_fee=b.platform_fee,
        discount_amount=b.discount_amount,
        total_amount=b.total_amount,
        status=b.status,
        payment_status=b.payment_status,
        payment_method=b.transaction.payment_method if b.transaction else None,
        transaction_ref=b.transaction.transaction_ref if b.transaction else None,
        qr_payload=b.qr_payload,
        cancellation_reason=b.cancellation_reason,
        is_repeat_booking=b.is_repeat_booking,
        created_at=b.created_at,
        cancelled_at=b.cancelled_at,
    )


@router.get("/me", response_model=list[BookingOut])
def list_my_bookings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    bookings = (
        db.execute(
            select(Booking)
            .options(
                joinedload(Booking.facility),
                joinedload(Booking.slot),
                joinedload(Booking.transaction),
            )
            .where(Booking.user_id == current_user.id)
            .order_by(Booking.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [_serialize_booking(b) for b in bookings]


@router.post("", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
def create_booking(
    payload: BookingCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    facility = db.get(ParkingFacility, payload.facility_id)
    if not facility:
        raise HTTPException(status_code=404, detail="Selected parking facility not found.")

    slot: ParkingSlot | None = None
    if payload.slot_id is not None:
        slot = db.get(ParkingSlot, payload.slot_id)
        if not slot or slot.facility_id != facility.id:
            raise HTTPException(status_code=404, detail="Selected slot not found in this facility.")
        if slot.status != "available":
            raise HTTPException(
                status_code=409,
                detail=f"Slot {slot.slot_code} is currently {slot.status}. Please select an available bay.",
            )
    else:
        # Auto-assign best matching available bay
        preferred_type = "ev" if payload.vehicle_type == "EV" else "standard"
        slot = db.scalar(
            select(ParkingSlot)
            .where(
                ParkingSlot.facility_id == facility.id,
                ParkingSlot.status == "available",
                ParkingSlot.slot_type == preferred_type,
            )
            .order_by(ParkingSlot.id)
        )
        if not slot:
            slot = db.scalar(
                select(ParkingSlot)
                .where(ParkingSlot.facility_id == facility.id, ParkingSlot.status == "available")
                .order_by(ParkingSlot.id)
            )
        if not slot:
            raise HTTPException(
                status_code=409,
                detail="No simulated slots are currently available at this facility. Try a nearby AI-recommended hub.",
            )

    # Check if this is a repeat booking for this customer
    prior_bookings = (
        db.scalar(
            select(func.count(Booking.id)).where(
                Booking.user_id == current_user.id,
                Booking.status != "cancelled",
            )
        )
        or 0
    )
    is_repeat = prior_bookings > 0

    rate = round(facility.current_hourly_rate * slot.price_multiplier, 2)
    subtotal = round(rate * payload.duration_hours, 2)
    platform_fee = 12.0

    discount_amount = 0.0
    if payload.promo_code:
        code = payload.promo_code.strip().upper()
        if code in PROMO_DISCOUNTS:
            discount_amount = round(subtotal * PROMO_DISCOUNTS[code], 2)
        else:
            raise HTTPException(
                status_code=400,
                detail="Invalid promo code. Try PARKIQ10, EVGREEN15, or PARKPLUS20.",
            )

    total_amount = round(max(20.0, subtotal + platform_fee - discount_amount), 2)
    start_dt = payload.start_time if payload.start_time.tzinfo else payload.start_time.replace(tzinfo=timezone.utc)
    end_dt = start_dt + timedelta(hours=payload.duration_hours)

    now = datetime.now(timezone.utc)
    booking_code = f"PKQ-{now.strftime('%m%d')}-{random.randint(10000, 99999)}"
    qr_payload = json.dumps(
        {
            "platform": "ParkIQ",
            "booking_code": booking_code,
            "facility": facility.name,
            "slot": slot.slot_code,
            "floor": slot.floor,
            "vehicle": payload.vehicle_number.upper().strip(),
            "valid_from": start_dt.isoformat(),
            "valid_until": end_dt.isoformat(),
            "simulated_pass": True,
        }
    )

    booking = Booking(
        booking_code=booking_code,
        user_id=current_user.id,
        facility_id=facility.id,
        slot_id=slot.id,
        vehicle_number=payload.vehicle_number.upper().strip(),
        vehicle_type=payload.vehicle_type,
        start_time=start_dt,
        end_time=end_dt,
        duration_hours=payload.duration_hours,
        hourly_rate_applied=rate,
        subtotal_amount=subtotal,
        platform_fee=platform_fee,
        discount_amount=discount_amount,
        total_amount=total_amount,
        status="confirmed",
        payment_status="paid",
        qr_payload=qr_payload,
        is_repeat_booking=is_repeat,
        is_synthetic=False,
    )
    slot.status = "reserved"
    slot.updated_at = now

    db.add(booking)
    db.flush()

    tx = Transaction(
        booking_id=booking.id,
        user_id=current_user.id,
        facility_id=facility.id,
        amount=total_amount,
        currency="INR",
        payment_method=payload.payment_method,
        transaction_ref=f"TXN-SIM-{booking.id:05d}-{uuid.uuid4().hex[:6].upper()}",
        status="completed",
        is_simulated=True,
    )
    db.add(tx)

    # Record live Product Analytics events into PostgreSQL
    sess_id = payload.session_id or f"live-{current_user.id}-{uuid.uuid4().hex[:8]}"
    db.add(
        AnalyticsEvent(
            event_name="booking_completed",
            user_id=current_user.id,
            session_id=sess_id,
            facility_id=facility.id,
            booking_id=booking.id,
            properties={
                "total_amount": total_amount,
                "duration_hours": payload.duration_hours,
                "slot_type": slot.slot_type,
            },
            is_synthetic=False,
        )
    )
    db.add(
        AnalyticsEvent(
            event_name="payment_completed",
            user_id=current_user.id,
            session_id=sess_id,
            facility_id=facility.id,
            booking_id=booking.id,
            properties={"amount": total_amount, "payment_method": payload.payment_method, "simulated": True},
            is_synthetic=False,
        )
    )
    if is_repeat:
        db.add(
            AnalyticsEvent(
                event_name="repeat_booking",
                user_id=current_user.id,
                session_id=sess_id,
                facility_id=facility.id,
                booking_id=booking.id,
                properties={"prior_bookings": prior_bookings},
                is_synthetic=False,
            )
        )

    db.commit()

    refreshed = db.execute(
        select(Booking)
        .options(
            joinedload(Booking.facility),
            joinedload(Booking.slot),
            joinedload(Booking.transaction),
        )
        .where(Booking.id == booking.id)
    ).scalar_one()

    return _serialize_booking(refreshed)


@router.post("/{booking_id}/cancel", response_model=BookingOut)
def cancel_booking(
    booking_id: int,
    payload: BookingCancelRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    booking = db.execute(
        select(Booking)
        .options(
            joinedload(Booking.facility),
            joinedload(Booking.slot),
            joinedload(Booking.transaction),
        )
        .where(Booking.id == booking_id)
    ).scalar_one_or_none()

    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    if booking.user_id != current_user.id and current_user.role not in ("admin", "operator"):
        raise HTTPException(status_code=403, detail="Not authorized to cancel this booking.")
    if booking.status == "cancelled":
        raise HTTPException(status_code=400, detail="Booking is already cancelled.")
    if booking.status == "completed":
        raise HTTPException(status_code=400, detail="Completed bookings cannot be cancelled.")

    now = datetime.now(timezone.utc)
    booking.status = "cancelled"
    booking.payment_status = "refunded"
    booking.cancellation_reason = payload.reason
    booking.cancelled_at = now

    if booking.slot and booking.slot.status == "reserved":
        booking.slot.status = "available"
        booking.slot.updated_at = now
    if booking.transaction:
        booking.transaction.status = "refunded"

    db.add(
        AnalyticsEvent(
            event_name="booking_cancelled",
            user_id=current_user.id,
            session_id=payload.session_id or f"cancel-{current_user.id}-{booking.id}",
            facility_id=booking.facility_id,
            booking_id=booking.id,
            properties={"reason": payload.reason, "refund_amount": booking.total_amount},
            is_synthetic=False,
        )
    )
    db.commit()
    db.refresh(booking)
    return _serialize_booking(booking)


@router.post("/verify-qr")
def verify_qr_gate_pass(
    body: dict,
    db: Session = Depends(get_db),
):
    """Simulates automated entry boom-barrier QR pass validation."""
    booking_code = str(body.get("booking_code", "")).strip()
    if not booking_code:
        raise HTTPException(status_code=400, detail="booking_code is required.")
    booking = db.execute(
        select(Booking)
        .options(joinedload(Booking.facility), joinedload(Booking.slot))
        .where(Booking.booking_code == booking_code)
    ).scalar_one_or_none()
    if not booking:
        return {"valid": False, "message": "Booking code not recognized by gate controller."}
    if booking.status == "cancelled":
        return {"valid": False, "message": "Booking was cancelled. Barrier remains closed."}
    return {
        "valid": True,
        "message": f"Barrier Opened (Simulated) — Welcome to {booking.facility.name}, Bay {booking.slot.slot_code if booking.slot else 'Auto'}",
        "booking_code": booking.booking_code,
        "vehicle_number": booking.vehicle_number,
        "slot_code": booking.slot.slot_code if booking.slot else None,
        "status": booking.status,
    }
