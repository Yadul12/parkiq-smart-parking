from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import create_access_token, get_current_user, hash_password, verify_password
from app.database import get_db
from app.models import User
from app.schemas import TokenResponse, UserLogin, UserOut, UserRegister

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.get("/demo-accounts")
def get_demo_accounts():
    """Returns clearly labeled demo credentials for interview / role exploration."""
    return {
        "accounts": [
            {
                "role": "customer",
                "name": "Aarav Mehta",
                "email": "customer@parkiq.demo",
                "password": "ParkIQ@2026",
                "badge": "EV Commuter • Gurugram",
                "description": "Discover hubs on map, view AI matches, book & generate QR passes.",
            },
            {
                "role": "operator",
                "name": "Priya Nair",
                "email": "operator@parkiq.demo",
                "password": "ParkIQ@2026",
                "badge": "NCR Parking Ops • 8 Hubs",
                "description": "Monitor simulated occupancy, manage bays, forecast demand & apply AI pricing.",
            },
            {
                "role": "admin",
                "name": "Rohan Kapoor",
                "email": "admin@parkiq.demo",
                "password": "ParkIQ@2026",
                "badge": "Product & Growth Lead",
                "description": "Track funnel, DAU/WAU, retention cohorts, revenue KPIs & A/B experiments.",
            },
        ]
    }


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_user(payload: UserRegister, db: Session = Depends(get_db)):
    existing = db.scalar(select(User).where(User.email == payload.email.lower()))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        email=payload.email.lower(),
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        phone=payload.phone,
        vehicle_number=payload.vehicle_number or "DL 3C AB 4921",
        vehicle_type=payload.vehicle_type,
        preferred_amenities=payload.preferred_amenities,
        home_lat=28.4950,
        home_lng=77.0895,
        is_synthetic=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=TokenResponse)
def login_user(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    token = create_access_token(user)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)
