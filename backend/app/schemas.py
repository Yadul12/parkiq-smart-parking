from datetime import datetime
from typing import Any
from pydantic import BaseModel, ConfigDict, EmailStr, Field


# --- Auth Schemas ---
class UserRegister(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=6, max_length=100)
    role: str = Field(default="customer", pattern="^(customer|operator|admin)$")
    phone: str | None = None
    vehicle_number: str | None = Field(default="DL 3C AB 4921", max_length=32)
    vehicle_type: str = Field(default="4W", pattern="^(4W|2W|EV)$")
    preferred_amenities: list[str] = Field(default_factory=lambda: ["Covered", "24/7 CCTV"])


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: str
    phone: str | None = None
    vehicle_number: str | None = None
    vehicle_type: str
    preferred_amenities: list[str]
    home_lat: float | None = None
    home_lng: float | None = None
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Facility & Slot Schemas ---
class SlotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    facility_id: int
    slot_code: str
    floor: str
    zone_label: str
    slot_type: str
    status: str
    price_multiplier: float
    updated_at: datetime


class SlotCreate(BaseModel):
    slot_code: str = Field(min_length=2, max_length=24)
    floor: str = Field(default="B1", max_length=32)
    zone_label: str = Field(default="Zone A", max_length=32)
    slot_type: str = Field(default="standard", pattern="^(standard|ev|compact|accessible|vip)$")
    price_multiplier: float = Field(default=1.0, ge=0.5, le=2.5)


class SlotStatusUpdate(BaseModel):
    status: str = Field(pattern="^(available|occupied|reserved|maintenance)$")


class FacilitySummary(BaseModel):
    id: int
    slug: str
    name: str
    city: str
    zone: str
    address: str
    facility_type: str
    latitude: float
    longitude: float
    description: str
    image_url: str
    gallery_urls: list[str]
    amenities: list[str]
    base_hourly_rate: float
    current_hourly_rate: float
    min_hourly_rate: float
    max_hourly_rate: float
    dynamic_pricing_enabled: bool
    rating: float
    review_count: int
    operating_hours: str
    total_slots: int
    available_slots: int
    occupied_slots: int
    reserved_slots: int
    maintenance_slots: int
    occupancy_rate: float
    distance_km: float | None = None
    demand_level: str
    predicted_next_hour_occupancy: float
    ai_match_score: float | None = None
    ai_reason: str | None = None
    is_synthetic: bool = True
    availability_disclaimer: str = "Simulated availability based on synthetic telemetry"


class FacilityDetail(FacilitySummary):
    slots: list[SlotOut]


# --- Booking & Payment Schemas ---
class BookingCreate(BaseModel):
    facility_id: int
    slot_id: int | None = None
    vehicle_number: str = Field(min_length=4, max_length=32)
    vehicle_type: str = Field(default="4W", pattern="^(4W|2W|EV)$")
    start_time: datetime
    duration_hours: float = Field(ge=1.0, le=24.0)
    payment_method: str = Field(default="upi", pattern="^(upi|card|wallet|fastag_sim)$")
    promo_code: str | None = None
    session_id: str | None = None


class BookingCancelRequest(BaseModel):
    reason: str = Field(default="Plans changed", max_length=240)
    session_id: str | None = None


class BookingOut(BaseModel):
    id: int
    booking_code: str
    user_id: int
    facility_id: int
    facility_name: str
    facility_zone: str
    facility_address: str
    facility_image: str
    slot_id: int | None
    slot_code: str | None
    slot_floor: str | None
    slot_type: str | None
    vehicle_number: str
    vehicle_type: str
    start_time: datetime
    end_time: datetime
    duration_hours: float
    hourly_rate_applied: float
    subtotal_amount: float
    platform_fee: float
    discount_amount: float
    total_amount: float
    status: str
    payment_status: str
    payment_method: str | None = None
    transaction_ref: str | None = None
    qr_payload: str
    cancellation_reason: str | None = None
    is_repeat_booking: bool
    created_at: datetime
    cancelled_at: datetime | None = None


# --- AI Schemas ---
class DemandPredictionRequest(BaseModel):
    facility_id: int
    target_hour: int | None = Field(default=None, ge=0, le=23)
    target_day_of_week: int | None = Field(default=None, ge=0, le=6)
    horizon_hours: int = Field(default=24, ge=6, le=72)


class AiAssistantRequest(BaseModel):
    prompt: str = Field(min_length=2, max_length=800)
    role_context: str = Field(default="customer", pattern="^(customer|operator|admin)$")
    facility_id: int | None = None


class ApplyPricingRequest(BaseModel):
    facility_id: int
    new_rate: float = Field(ge=10.0, le=500.0)
    source: str = Field(default="ai_recommendation", pattern="^(ai_recommendation|manual|revert)$")
    rationale: str = Field(default="Applied ParkIQ AI demand-based pricing recommendation", max_length=500)


# --- Analytics Event Schemas ---
class AnalyticsEventCreate(BaseModel):
    event_name: str = Field(
        pattern="^(search_initiated|parking_location_viewed|booking_initiated|booking_completed|payment_completed|booking_cancelled|repeat_booking)$"
    )
    session_id: str = Field(min_length=4, max_length=80)
    facility_id: int | None = None
    booking_id: int | None = None
    properties: dict[str, Any] = Field(default_factory=dict)


# --- Experiment Calculator Schema ---
class SampleSizeCalcRequest(BaseModel):
    baseline_rate: float = Field(gt=0.001, lt=0.99)
    mde_relative: float = Field(gt=0.01, lt=2.0)
    alpha: float = Field(default=0.05, gt=0.001, lt=0.2)
    power: float = Field(default=0.80, gt=0.5, lt=0.99)
    daily_traffic: int = Field(default=2500, ge=50, le=1000000)


class ExperimentStatCheckRequest(BaseModel):
    control_n: int = Field(ge=20)
    control_conversions: int = Field(ge=0)
    treatment_n: int = Field(ge=20)
    treatment_conversions: int = Field(ge=0)
    alpha: float = Field(default=0.05, gt=0.001, lt=0.2)
