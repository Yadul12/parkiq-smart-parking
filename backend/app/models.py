from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    Index,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="customer", index=True)  # customer, operator, admin
    phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    vehicle_number: Mapped[str | None] = mapped_column(String(32), nullable=True)
    vehicle_type: Mapped[str] = mapped_column(String(32), default="4W")  # 4W, 2W, EV
    preferred_amenities: Mapped[list] = mapped_column(JSON, default=list)
    home_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    home_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    bookings: Mapped[list["Booking"]] = relationship("Booking", back_populates="user")
    operated_facilities: Mapped[list["ParkingFacility"]] = relationship(
        "ParkingFacility", back_populates="operator"
    )


class ParkingFacility(Base):
    __tablename__ = "parking_facilities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    city: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    zone: Mapped[str] = mapped_column(String(120), nullable=False)
    address: Mapped[str] = mapped_column(String(350), nullable=False)
    facility_type: Mapped[str] = mapped_column(
        String(50), nullable=False, index=True
    )  # corporate_hub, mall, airport, metro, high_street
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    image_url: Mapped[str] = mapped_column(String(300), nullable=False)
    gallery_urls: Mapped[list] = mapped_column(JSON, default=list)
    amenities: Mapped[list] = mapped_column(JSON, default=list)
    base_hourly_rate: Mapped[float] = mapped_column(Float, nullable=False)
    current_hourly_rate: Mapped[float] = mapped_column(Float, nullable=False)
    min_hourly_rate: Mapped[float] = mapped_column(Float, nullable=False)
    max_hourly_rate: Mapped[float] = mapped_column(Float, nullable=False)
    dynamic_pricing_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    rating: Mapped[float] = mapped_column(Float, default=4.5)
    review_count: Mapped[int] = mapped_column(Integer, default=120)
    operating_hours: Mapped[str] = mapped_column(String(80), default="24x7")
    total_slots: Mapped[int] = mapped_column(Integer, nullable=False)
    operator_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    operator: Mapped["User | None"] = relationship("User", back_populates="operated_facilities")
    slots: Mapped[list["ParkingSlot"]] = relationship(
        "ParkingSlot", back_populates="facility", cascade="all, delete-orphan"
    )
    bookings: Mapped[list["Booking"]] = relationship("Booking", back_populates="facility")
    occupancy_snapshots: Mapped[list["OccupancySnapshot"]] = relationship(
        "OccupancySnapshot", back_populates="facility", cascade="all, delete-orphan"
    )
    pricing_logs: Mapped[list["PricingAuditLog"]] = relationship(
        "PricingAuditLog", back_populates="facility", cascade="all, delete-orphan"
    )


class ParkingSlot(Base):
    __tablename__ = "parking_slots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    facility_id: Mapped[int] = mapped_column(ForeignKey("parking_facilities.id"), index=True, nullable=False)
    slot_code: Mapped[str] = mapped_column(String(24), nullable=False)
    floor: Mapped[str] = mapped_column(String(32), default="B1")
    zone_label: Mapped[str] = mapped_column(String(32), default="Zone A")
    slot_type: Mapped[str] = mapped_column(String(32), default="standard")  # standard, ev, compact, accessible, vip
    status: Mapped[str] = mapped_column(
        String(32), default="available", index=True
    )  # available, occupied, reserved, maintenance
    price_multiplier: Mapped[float] = mapped_column(Float, default=1.0)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    facility: Mapped["ParkingFacility"] = relationship("ParkingFacility", back_populates="slots")
    bookings: Mapped[list["Booking"]] = relationship("Booking", back_populates="slot")


class Booking(Base):
    __tablename__ = "bookings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    booking_code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True, nullable=False)
    facility_id: Mapped[int] = mapped_column(ForeignKey("parking_facilities.id"), index=True, nullable=False)
    slot_id: Mapped[int | None] = mapped_column(ForeignKey("parking_slots.id"), nullable=True)
    vehicle_number: Mapped[str] = mapped_column(String(32), nullable=False)
    vehicle_type: Mapped[str] = mapped_column(String(24), default="4W")
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    end_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    duration_hours: Mapped[float] = mapped_column(Float, nullable=False)
    hourly_rate_applied: Mapped[float] = mapped_column(Float, nullable=False)
    subtotal_amount: Mapped[float] = mapped_column(Float, nullable=False)
    platform_fee: Mapped[float] = mapped_column(Float, default=12.0)
    discount_amount: Mapped[float] = mapped_column(Float, default=0.0)
    total_amount: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), default="confirmed", index=True
    )  # pending, confirmed, active, completed, cancelled
    payment_status: Mapped[str] = mapped_column(
        String(32), default="paid"
    )  # pending, paid, refunded
    qr_payload: Mapped[str] = mapped_column(Text, nullable=False)
    cancellation_reason: Mapped[str | None] = mapped_column(String(250), nullable=True)
    is_repeat_booking: Mapped[bool] = mapped_column(Boolean, default=False)
    experiment_variant: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped["User"] = relationship("User", back_populates="bookings")
    facility: Mapped["ParkingFacility"] = relationship("ParkingFacility", back_populates="bookings")
    slot: Mapped["ParkingSlot | None"] = relationship("ParkingSlot", back_populates="bookings")
    transaction: Mapped["Transaction | None"] = relationship(
        "Transaction", back_populates="booking", uselist=False, cascade="all, delete-orphan"
    )


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    booking_id: Mapped[int] = mapped_column(ForeignKey("bookings.id"), unique=True, nullable=False)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True, nullable=False)
    facility_id: Mapped[int] = mapped_column(ForeignKey("parking_facilities.id"), index=True, nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="INR")
    payment_method: Mapped[str] = mapped_column(String(32), default="upi")  # upi, card, wallet, fastag_sim
    transaction_ref: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="completed", index=True)  # completed, refunded, failed
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    booking: Mapped["Booking"] = relationship("Booking", back_populates="transaction")


class OccupancySnapshot(Base):
    __tablename__ = "occupancy_snapshots"
    __table_args__ = (
        Index("ix_occ_facility_ts", "facility_id", "recorded_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    facility_id: Mapped[int] = mapped_column(ForeignKey("parking_facilities.id"), nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    hour_of_day: Mapped[int] = mapped_column(Integer, nullable=False)
    day_of_week: Mapped[int] = mapped_column(Integer, nullable=False)  # 0=Mon .. 6=Sun
    occupied_slots: Mapped[int] = mapped_column(Integer, nullable=False)
    total_slots: Mapped[int] = mapped_column(Integer, nullable=False)
    occupancy_rate: Mapped[float] = mapped_column(Float, nullable=False)
    applied_hourly_rate: Mapped[float] = mapped_column(Float, nullable=False)
    hourly_revenue: Mapped[float] = mapped_column(Float, nullable=False)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=True)

    facility: Mapped["ParkingFacility"] = relationship("ParkingFacility", back_populates="occupancy_snapshots")


class AnalyticsEvent(Base):
    __tablename__ = "analytics_events"
    __table_args__ = (
        Index("ix_events_name_ts", "event_name", "created_at"),
        Index("ix_events_user_ts", "user_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    event_name: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    session_id: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    facility_id: Mapped[int | None] = mapped_column(ForeignKey("parking_facilities.id"), nullable=True)
    booking_id: Mapped[int | None] = mapped_column(ForeignKey("bookings.id"), nullable=True)
    properties: Mapped[dict] = mapped_column(JSON, default=dict)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class PricingAuditLog(Base):
    __tablename__ = "pricing_audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    facility_id: Mapped[int] = mapped_column(ForeignKey("parking_facilities.id"), index=True, nullable=False)
    changed_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    previous_rate: Mapped[float] = mapped_column(Float, nullable=False)
    new_rate: Mapped[float] = mapped_column(Float, nullable=False)
    source: Mapped[str] = mapped_column(String(40), default="ai_recommendation")  # ai_recommendation, manual, revert
    rationale: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    facility: Mapped["ParkingFacility"] = relationship("ParkingFacility", back_populates="pricing_logs")


class Experiment(Base):
    __tablename__ = "experiments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    key: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="completed")  # running, completed, paused
    hypothesis: Mapped[str] = mapped_column(Text, nullable=False)
    control_name: Mapped[str] = mapped_column(String(120), nullable=False)
    control_description: Mapped[str] = mapped_column(Text, nullable=False)
    treatment_name: Mapped[str] = mapped_column(String(120), nullable=False)
    treatment_description: Mapped[str] = mapped_column(Text, nullable=False)
    primary_metric_name: Mapped[str] = mapped_column(String(120), nullable=False)
    primary_metric_type: Mapped[str] = mapped_column(String(32), default="proportion")  # proportion, continuous
    primary_metric_unit: Mapped[str] = mapped_column(String(24), default="%")
    secondary_metrics: Mapped[list] = mapped_column(JSON, default=list)
    sample_size_assumptions: Mapped[dict] = mapped_column(JSON, default=dict)
    control_sample_size: Mapped[int] = mapped_column(Integer, nullable=False)
    treatment_sample_size: Mapped[int] = mapped_column(Integer, nullable=False)
    control_conversions: Mapped[int | None] = mapped_column(Integer, nullable=True)
    treatment_conversions: Mapped[int | None] = mapped_column(Integer, nullable=True)
    control_mean: Mapped[float] = mapped_column(Float, nullable=False)
    control_std: Mapped[float | None] = mapped_column(Float, nullable=True)
    treatment_mean: Mapped[float] = mapped_column(Float, nullable=False)
    treatment_std: Mapped[float | None] = mapped_column(Float, nullable=True)
    traffic_split_treatment: Mapped[float] = mapped_column(Float, default=0.5)
    duration_days: Mapped[int] = mapped_column(Integer, default=21)
    daily_trend: Mapped[list] = mapped_column(JSON, default=list)
    guardrail_metrics: Mapped[list] = mapped_column(JSON, default=list)
    product_decision: Mapped[str] = mapped_column(Text, nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
