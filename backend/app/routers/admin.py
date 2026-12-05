from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import get_optional_user, require_roles
from app.database import get_db
from app.models import AnalyticsEvent, ParkingFacility, User
from app.schemas import AnalyticsEventCreate
from app.services.analytics import compute_product_analytics

router = APIRouter(tags=["Admin & Product Analytics"])


@router.post("/api/analytics/events", status_code=status.HTTP_201_CREATED)
def track_analytics_event(
    payload: AnalyticsEventCreate,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    """Ingests live product analytics events directly into PostgreSQL."""
    ev = AnalyticsEvent(
        event_name=payload.event_name,
        user_id=current_user.id if current_user else None,
        session_id=payload.session_id,
        facility_id=payload.facility_id,
        booking_id=payload.booking_id,
        properties=payload.properties,
        is_synthetic=False,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return {
        "id": ev.id,
        "event_name": ev.event_name,
        "session_id": ev.session_id,
        "created_at": ev.created_at.isoformat(),
    }


@router.get("/api/admin/overview")
def admin_overview(
    days: int = Query(default=30, ge=7, le=90),
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return compute_product_analytics(db, days=days)


@router.get("/api/admin/events")
def recent_analytics_events(
    limit: int = Query(default=40, ge=5, le=200),
    event_name: str | None = Query(default=None),
    live_only: bool = Query(default=False),
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    q = (
        select(AnalyticsEvent, User.full_name, User.email, ParkingFacility.name)
        .outerjoin(User, AnalyticsEvent.user_id == User.id)
        .outerjoin(ParkingFacility, AnalyticsEvent.facility_id == ParkingFacility.id)
        .order_by(AnalyticsEvent.created_at.desc())
    )
    if event_name and event_name != "all":
        q = q.where(AnalyticsEvent.event_name == event_name)
    if live_only:
        q = q.where(AnalyticsEvent.is_synthetic.is_(False))
    rows = db.execute(q.limit(limit)).all()

    return [
        {
            "id": ev.id,
            "event_name": ev.event_name,
            "user_name": uname or "Anonymous",
            "user_email": uemail,
            "session_id": ev.session_id,
            "facility_name": fname,
            "booking_id": ev.booking_id,
            "properties": ev.properties or {},
            "is_synthetic": ev.is_synthetic,
            "created_at": ev.created_at.isoformat(),
        }
        for ev, uname, uemail, fname in rows
    ]
