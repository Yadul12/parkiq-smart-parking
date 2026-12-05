import json
import math
import random
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.models import (
    AnalyticsEvent,
    Booking,
    Experiment,
    OccupancySnapshot,
    ParkingFacility,
    ParkingSlot,
    PricingAuditLog,
    Transaction,
    User,
)
from app.services.ai_engine import ARCHETYPE_HOURLY_PRIORS

FACILITIES_SEED = [
    {
        "slug": "dlf-cyberhub-smart-deck",
        "name": "DLF CyberHub Smart Deck",
        "city": "Gurugram",
        "zone": "DLF Cyber City, Phase 2",
        "address": "Tower 8B Basement & Multi-Level Deck, DLF CyberHub, Gurugram 122002",
        "facility_type": "corporate_hub",
        "latitude": 28.4950,
        "longitude": 77.0895,
        "description": "Flagship automated multi-level parking structure serving CyberHub dining & Fortune 500 tech campuses with license-plate QR entry, covered EV chargers, and real-time bay guidance.",
        "image_url": "/images/cyberhub-deck.jpg",
        "gallery_urls": ["/images/cyberhub-deck.jpg", "/images/aerocity-ev-hub.jpg", "/images/mall-valet-plaza.jpg"],
        "amenities": ["EV Fast Charging", "Covered", "24/7 CCTV", "QR Express Entry", "Valet Available"],
        "base_hourly_rate": 80.0,
        "current_hourly_rate": 80.0,
        "min_hourly_rate": 50.0,
        "max_hourly_rate": 140.0,
        "rating": 4.8,
        "review_count": 642,
        "operating_hours": "24x7",
        "total_slots": 48,
    },
    {
        "slug": "aerocity-t3-ev-hub",
        "name": "Aerocity Terminal 3 EV Hub",
        "city": "New Delhi",
        "zone": "IGI Airport Aerocity",
        "address": "Worldmark 2 Podium & Underground Bay, Hospitality District, Aerocity, New Delhi 110037",
        "facility_type": "airport",
        "latitude": 28.5526,
        "longitude": 77.1211,
        "description": "Executive airport and hotel corridor smart hub with high-speed 60kW DC EV charging bays, luggage assistance, and instant QR checkout built for flyers and business travelers.",
        "image_url": "/images/aerocity-ev-hub.jpg",
        "gallery_urls": ["/images/aerocity-ev-hub.jpg", "/images/cyberhub-deck.jpg", "/images/mall-valet-plaza.jpg"],
        "amenities": ["EV Fast Charging", "Covered", "24/7 CCTV", "QR Express Entry", "Wheelchair Access", "Valet Available"],
        "base_hourly_rate": 120.0,
        "current_hourly_rate": 120.0,
        "min_hourly_rate": 85.0,
        "max_hourly_rate": 195.0,
        "rating": 4.9,
        "review_count": 518,
        "operating_hours": "24x7",
        "total_slots": 44,
    },
    {
        "slug": "ambience-mall-valet-plaza",
        "name": "Ambience Mall Valet Plaza",
        "city": "Gurugram",
        "zone": "NH-8 DLF Phase 3",
        "address": "Gate 4 Underground Smart Parking, Ambience Island, NH-48, Gurugram 122002",
        "facility_type": "mall",
        "latitude": 28.5046,
        "longitude": 77.0968,
        "description": "High-capacity subterranean retail parking plaza with wide SUV bays, express mall elevator access, family zones, and contactless exit barriers.",
        "image_url": "/images/mall-valet-plaza.jpg",
        "gallery_urls": ["/images/mall-valet-plaza.jpg", "/images/cyberhub-deck.jpg", "/images/aerocity-ev-hub.jpg"],
        "amenities": ["Covered", "Valet Available", "24/7 CCTV", "Wheelchair Access", "Car Wash"],
        "base_hourly_rate": 70.0,
        "current_hourly_rate": 70.0,
        "min_hourly_rate": 45.0,
        "max_hourly_rate": 125.0,
        "rating": 4.6,
        "review_count": 891,
        "operating_hours": "09:00 AM - 12:30 AM",
        "total_slots": 40,
    },
    {
        "slug": "huda-city-solar-park-ride",
        "name": "Millennium City Solar Park & Ride",
        "city": "Gurugram",
        "zone": "Sector 29 Metro Hub",
        "address": "South Gate Metro Plaza, Sector 29, Millennium City Centre, Gurugram 122009",
        "facility_type": "metro",
        "latitude": 28.4593,
        "longitude": 77.0725,
        "description": "Solar-canopy commuter Park & Ride connected directly to Yellow Line Metro concourse with affordable daily passes, EV slow-charge bays, and shaded two-wheeler decks.",
        "image_url": "/images/metro-park-ride.jpg",
        "gallery_urls": ["/images/metro-park-ride.jpg", "/images/aerocity-ev-hub.jpg", "/images/cyberhub-deck.jpg"],
        "amenities": ["Solar Shaded", "EV Fast Charging", "24/7 CCTV", "QR Express Entry", "Metro Connected"],
        "base_hourly_rate": 40.0,
        "current_hourly_rate": 40.0,
        "min_hourly_rate": 25.0,
        "max_hourly_rate": 75.0,
        "rating": 4.5,
        "review_count": 432,
        "operating_hours": "05:30 AM - 11:45 PM",
        "total_slots": 42,
    },
    {
        "slug": "connaught-place-radial-deck",
        "name": "Connaught Place Radial Underground",
        "city": "New Delhi",
        "zone": "Connaught Place Outer Circle",
        "address": "Block B & Baba Kharak Singh Marg Smart Basement, Connaught Place, New Delhi 110001",
        "facility_type": "high_street",
        "latitude": 28.6315,
        "longitude": 77.2167,
        "description": "Central Delhi heritage commercial district underground parking eliminating inner-circle cruising with guaranteed pre-booked QR bays and automated guidance.",
        "image_url": "/images/mall-valet-plaza.jpg",
        "gallery_urls": ["/images/mall-valet-plaza.jpg", "/images/cyberhub-deck.jpg", "/images/metro-park-ride.jpg"],
        "amenities": ["Covered", "24/7 CCTV", "QR Express Entry", "Wheelchair Access"],
        "base_hourly_rate": 90.0,
        "current_hourly_rate": 90.0,
        "min_hourly_rate": 60.0,
        "max_hourly_rate": 150.0,
        "rating": 4.4,
        "review_count": 725,
        "operating_hours": "07:00 AM - 12:00 AM",
        "total_slots": 36,
    },
    {
        "slug": "one-horizon-executive-deck",
        "name": "One Horizon Center Executive Deck",
        "city": "Gurugram",
        "zone": "Golf Course Road, Sector 43",
        "address": "Golf Course Road, DLF Phase 5, Sector 43, Gurugram 122002",
        "facility_type": "corporate_hub",
        "latitude": 28.4590,
        "longitude": 77.0972,
        "description": "Grade-A commercial tower smart parking offering VIP executive bays, dedicated EV charging wing, and zero-wait QR barrier automation for corporate visitors.",
        "image_url": "/images/cyberhub-deck.jpg",
        "gallery_urls": ["/images/cyberhub-deck.jpg", "/images/mall-valet-plaza.jpg", "/images/aerocity-ev-hub.jpg"],
        "amenities": ["EV Fast Charging", "Covered", "Valet Available", "24/7 CCTV", "QR Express Entry"],
        "base_hourly_rate": 100.0,
        "current_hourly_rate": 100.0,
        "min_hourly_rate": 65.0,
        "max_hourly_rate": 165.0,
        "rating": 4.8,
        "review_count": 310,
        "operating_hours": "24x7",
        "total_slots": 36,
    },
    {
        "slug": "select-citywalk-saket-bay",
        "name": "Select Citywalk Saket Smart Bay",
        "city": "New Delhi",
        "zone": "Saket District Centre",
        "address": "A-3 District Centre, Press Enclave Marg, Saket, New Delhi 110017",
        "facility_type": "mall",
        "latitude": 28.5285,
        "longitude": 77.2190,
        "description": "South Delhi's premier retail & cinema hub smart parking featuring dedicated EV fast lanes, weekend surge smoothing, and real-time bay reservations.",
        "image_url": "/images/aerocity-ev-hub.jpg",
        "gallery_urls": ["/images/aerocity-ev-hub.jpg", "/images/mall-valet-plaza.jpg", "/images/cyberhub-deck.jpg"],
        "amenities": ["EV Fast Charging", "Covered", "Valet Available", "24/7 CCTV", "Wheelchair Access"],
        "base_hourly_rate": 75.0,
        "current_hourly_rate": 75.0,
        "min_hourly_rate": 50.0,
        "max_hourly_rate": 135.0,
        "rating": 4.7,
        "review_count": 564,
        "operating_hours": "09:30 AM - 12:00 AM",
        "total_slots": 38,
    },
    {
        "slug": "mg-road-metro-green-canopy",
        "name": "MG Road Metro Green Canopy",
        "city": "Gurugram",
        "zone": "Mehrauli-Gurgaon Road",
        "address": "Adjacent MG Road Metro Gate 2, Sector 28, Gurugram 122002",
        "facility_type": "metro",
        "latitude": 28.4795,
        "longitude": 77.0802,
        "description": "Eco-engineered solar shaded commuter deck linking MG Road malls and metro riders with fast UPI/QR entry and predictable hourly caps.",
        "image_url": "/images/metro-park-ride.jpg",
        "gallery_urls": ["/images/metro-park-ride.jpg", "/images/cyberhub-deck.jpg", "/images/mall-valet-plaza.jpg"],
        "amenities": ["Solar Shaded", "24/7 CCTV", "QR Express Entry", "Metro Connected"],
        "base_hourly_rate": 45.0,
        "current_hourly_rate": 45.0,
        "min_hourly_rate": 30.0,
        "max_hourly_rate": 80.0,
        "rating": 4.5,
        "review_count": 287,
        "operating_hours": "05:30 AM - 11:30 PM",
        "total_slots": 36,
    },
]


def _make_qr_payload(booking_code: str, facility_name: str, slot_code: str, vehicle: str, start: datetime, end: datetime) -> str:
    return json.dumps(
        {
            "platform": "ParkIQ",
            "booking_code": booking_code,
            "facility": facility_name,
            "slot": slot_code,
            "vehicle": vehicle,
            "valid_from": start.isoformat(),
            "valid_until": end.isoformat(),
            "simulated_pass": True,
        }
    )


def seed_database(db: Session) -> dict[str, int]:
    # Transaction-scoped PostgreSQL advisory lock prevents race conditions on parallel cold starts
    db.execute(text("SELECT pg_advisory_xact_lock(20260412)"))
    existing_facilities = db.scalar(select(func.count(ParkingFacility.id))) or 0
    if existing_facilities > 0:
        return {"seeded": 0, "existing_facilities": existing_facilities}

    rng = random.Random(20260412)
    now = datetime.now(timezone.utc)
    demo_pw_hash = hash_password("ParkIQ@2026")

    # 1. Core Demo Accounts (Customer, Operator, Product Admin)
    demo_customer = User(
        email="customer@parkiq.demo",
        full_name="Aarav Mehta",
        password_hash=demo_pw_hash,
        role="customer",
        phone="+91 98110 44210",
        vehicle_number="HR 26 EV 9042",
        vehicle_type="EV",
        preferred_amenities=["EV Fast Charging", "Covered", "24/7 CCTV"],
        home_lat=28.4895,
        home_lng=77.0880,
        is_synthetic=False,
        created_at=now - timedelta(days=34),
    )
    demo_operator = User(
        email="operator@parkiq.demo",
        full_name="Priya Nair",
        password_hash=demo_pw_hash,
        role="operator",
        phone="+91 98102 77831",
        vehicle_number="DL 3C BK 1120",
        vehicle_type="4W",
        preferred_amenities=["Covered", "Valet Available"],
        home_lat=28.4950,
        home_lng=77.0895,
        is_synthetic=False,
        created_at=now - timedelta(days=45),
    )
    demo_admin = User(
        email="admin@parkiq.demo",
        full_name="Rohan Kapoor",
        password_hash=demo_pw_hash,
        role="admin",
        phone="+91 98711 55209",
        vehicle_number="DL 8C AY 7741",
        vehicle_type="4W",
        preferred_amenities=["QR Express Entry", "EV Fast Charging"],
        home_lat=28.5355,
        home_lng=77.1500,
        is_synthetic=False,
        created_at=now - timedelta(days=60),
    )
    db.add_all([demo_customer, demo_operator, demo_admin])
    db.flush()

    # 2. Synthetic Customer Cohort Pool (55 users spread over last 6 weeks for retention cohorts)
    first_names = [
        "Ananya", "Vikram", "Ishaan", "Meera", "Kabir", "Sneha", "Arjun", "Riya",
        "Dev", "Pooja", "Siddharth", "Kavya", "Aditya", "Neha", "Pranav", "Tanya",
        "Karan", "Divya", "Nikhil", "Shreya", "Varun", "Simran", "Harsh", "Aditi",
    ]
    last_names = [
        "Sharma", "Verma", "Malhotra", "Gupta", "Bhatia", "Khanna", "Joshi", "Iyer",
        "Reddy", "Saxena", "Chawla", "Sethi", "Bansal", "Chopra", "Sinha", "Gill",
    ]
    synthetic_customers: list[User] = [demo_customer]
    state_codes = ["DL", "HR", "UP"]

    for i in range(55):
        cohort_week_offset = rng.choices([0, 1, 2, 3, 4, 5], weights=[14, 15, 16, 17, 19, 19])[0]
        created_days_ago = cohort_week_offset * 7 + rng.randint(0, 6)
        fname = rng.choice(first_names)
        lname = rng.choice(last_names)
        vtype = rng.choices(["4W", "EV", "2W"], weights=[68, 22, 10])[0]
        plate = f"{rng.choice(state_codes)} {rng.randint(1, 29):02d} {chr(65+rng.randint(0,25))}{chr(65+rng.randint(0,25))} {rng.randint(1000,9999)}"
        u = User(
            email=f"{fname.lower()}.{lname.lower()}{i+1}@synthetic.parkiq.demo",
            full_name=f"{fname} {lname}",
            password_hash=demo_pw_hash,
            role="customer",
            phone=f"+91 98{rng.randint(10000000, 99999999)}",
            vehicle_number=plate,
            vehicle_type=vtype,
            preferred_amenities=rng.sample(["Covered", "EV Fast Charging", "24/7 CCTV", "QR Express Entry", "Valet Available"], k=2),
            home_lat=28.45 + rng.uniform(0.0, 0.18),
            home_lng=77.06 + rng.uniform(0.0, 0.16),
            is_synthetic=True,
            created_at=now - timedelta(days=created_days_ago, hours=rng.randint(1, 18)),
        )
        db.add(u)
        synthetic_customers.append(u)
    db.flush()

    # 3. Parking Facilities + Individual Parking Slots
    facilities: list[ParkingFacility] = []
    facility_slots_map: dict[int, list[ParkingSlot]] = {}

    ist_hour = (now + timedelta(hours=5, minutes=30)).hour

    for f_data in FACILITIES_SEED:
        fac = ParkingFacility(
            **f_data,
            operator_id=demo_operator.id,
            is_synthetic=True,
        )
        db.add(fac)
        db.flush()
        facilities.append(fac)

        # Target initial simulated occupancy aligned to current IST hour + archetype
        prior_occ = ARCHETYPE_HOURLY_PRIORS[fac.facility_type][ist_hour] / 100.0
        target_occ = max(0.28, min(0.88, prior_occ + rng.uniform(-0.08, 0.08)))
        total_n = fac.total_slots
        floors = ["B1", "B2", "L1"] if total_n >= 40 else ["B1", "B2"]
        zones = ["Zone A", "Zone B", "Zone C"]
        has_ev = "EV Fast Charging" in fac.amenities

        slots_for_fac: list[ParkingSlot] = []
        for idx in range(total_n):
            floor = floors[idx % len(floors)]
            zone = zones[(idx // 4) % len(zones)]
            if has_ev and idx < max(4, total_n // 5):
                stype = "ev"
                mult = 1.15
                prefix = "EV"
            elif idx == total_n - 1 or idx == total_n - 2:
                stype = "accessible"
                mult = 1.0
                prefix = "AC"
            elif idx >= total_n - 6:
                stype = "vip"
                mult = 1.25
                prefix = "VP"
            elif idx % 5 == 0:
                stype = "compact"
                mult = 0.9
                prefix = "CP"
            else:
                stype = "standard"
                mult = 1.0
                prefix = floor

            slot_code = f"{prefix}-{idx+1:02d}"
            # Determine simulated status
            r_val = rng.random()
            if idx == total_n - 3:
                status_val = "maintenance"
            elif r_val < target_occ * 0.85:
                status_val = "occupied"
            elif r_val < target_occ:
                status_val = "reserved"
            else:
                status_val = "available"

            slot = ParkingSlot(
                facility_id=fac.id,
                slot_code=slot_code,
                floor=floor,
                zone_label=zone,
                slot_type=stype,
                status=status_val,
                price_multiplier=mult,
            )
            db.add(slot)
            slots_for_fac.append(slot)
        db.flush()
        facility_slots_map[fac.id] = slots_for_fac

    # 4. Historical Hourly Occupancy Snapshots (14 days x 24h x 8 facilities = 2,688 rows)
    snapshots_batch: list[OccupancySnapshot] = []
    for fac in facilities:
        priors = ARCHETYPE_HOURLY_PRIORS[fac.facility_type]
        for day_back in range(14, 0, -1):
            base_day = (now - timedelta(days=day_back)).replace(minute=0, second=0, microsecond=0)
            for hr in range(24):
                ts = base_day.replace(hour=hr)
                local_ts = ts + timedelta(hours=5, minutes=30)
                local_hr = local_ts.hour
                dow = local_ts.weekday()
                is_weekend = dow >= 5

                base_occ = priors[local_hr]
                if fac.facility_type == "corporate_hub" and is_weekend:
                    base_occ *= 0.44
                elif fac.facility_type in ("mall", "high_street") and is_weekend:
                    base_occ = min(96.0, base_occ * 1.15)
                elif fac.facility_type == "metro" and is_weekend:
                    base_occ *= 0.62

                occ_rate = max(6.0, min(97.0, base_occ + rng.gauss(0, 5.2)))
                occupied_n = int(round((occ_rate / 100.0) * fac.total_slots))
                applied_rate = fac.base_hourly_rate * (1.15 if occ_rate > 82 else 1.0)
                hourly_rev = round(occupied_n * applied_rate * 0.68, 2)

                snapshots_batch.append(
                    OccupancySnapshot(
                        facility_id=fac.id,
                        recorded_at=ts,
                        hour_of_day=local_hr,
                        day_of_week=dow,
                        occupied_slots=occupied_n,
                        total_slots=fac.total_slots,
                        occupancy_rate=round(occ_rate, 1),
                        applied_hourly_rate=round(applied_rate, 2),
                        hourly_revenue=hourly_rev,
                        is_synthetic=True,
                    )
                )
    db.bulk_save_objects(snapshots_batch)

    # 5. Historical Bookings, Transactions & Funnel Analytics Events (30 days)
    user_booking_counts: dict[int, int] = {u.id: 0 for u in synthetic_customers}
    bookings_created = 0
    events_batch: list[AnalyticsEvent] = []
    pending_bookings: list[tuple[Booking, str, str, bool, int, datetime, float, float]] = []

    # Generate realistic funnel + bookings per day over the last 30 days
    for day_back in range(29, -1, -1):
        day_dt = now - timedelta(days=day_back)
        # Organic upward growth curve over the 30-day window
        daily_searches = int(38 + (29 - day_back) * 0.9 + rng.randint(-5, 7))
        eligible_users = [u for u in synthetic_customers if u.created_at <= day_dt + timedelta(hours=12)]
        if not eligible_users:
            eligible_users = [demo_customer]

        for s_idx in range(daily_searches):
            u = rng.choice(eligible_users)
            fac = rng.choices(
                facilities,
                weights=[18, 15, 14, 12, 11, 10, 11, 9],
            )[0]
            sess_id = f"syn-{day_back:02d}-{s_idx:03d}-{u.id}"
            ev_time = day_dt.replace(
                hour=rng.randint(7, 21),
                minute=rng.randint(0, 59),
                second=rng.randint(0, 59),
            )
            if ev_time > now:
                ev_time = now - timedelta(minutes=rng.randint(5, 90))

            # Stage 1: search_initiated
            events_batch.append(
                AnalyticsEvent(
                    event_name="search_initiated",
                    user_id=u.id,
                    session_id=sess_id,
                    properties={"city": fac.city, "query": fac.zone, "source": "synthetic_seed"},
                    is_synthetic=True,
                    created_at=ev_time,
                )
            )

            # Stage 2: parking_location_viewed (~68% of searches)
            if rng.random() > 0.68:
                continue
            events_batch.append(
                AnalyticsEvent(
                    event_name="parking_location_viewed",
                    user_id=u.id,
                    session_id=sess_id,
                    facility_id=fac.id,
                    properties={"facility_type": fac.facility_type, "hourly_rate": fac.base_hourly_rate},
                    is_synthetic=True,
                    created_at=ev_time + timedelta(seconds=35),
                )
            )

            # Stage 3: booking_initiated (~48% of views)
            if rng.random() > 0.48:
                continue
            events_batch.append(
                AnalyticsEvent(
                    event_name="booking_initiated",
                    user_id=u.id,
                    session_id=sess_id,
                    facility_id=fac.id,
                    properties={"vehicle_type": u.vehicle_type},
                    is_synthetic=True,
                    created_at=ev_time + timedelta(seconds=80),
                )
            )

            # Stage 4 & 5: booking_completed + payment_completed (~74% of booking_initiated)
            if rng.random() > 0.74:
                continue

            dur = float(rng.choices([1, 2, 3, 4, 6, 8], weights=[14, 30, 24, 16, 10, 6])[0])
            slot = rng.choice(facility_slots_map[fac.id])
            rate = round(fac.base_hourly_rate * slot.price_multiplier, 2)
            subtotal = round(rate * dur, 2)
            fee = 12.0
            discount = round(subtotal * 0.1, 2) if rng.random() < 0.18 else 0.0
            total_amt = round(max(25.0, subtotal + fee - discount), 2)

            is_repeat = user_booking_counts[u.id] > 0
            prior_cnt = user_booking_counts[u.id]
            user_booking_counts[u.id] += 1

            is_cancelled = rng.random() < 0.095
            status_str = "cancelled" if is_cancelled else ("active" if day_back == 0 and rng.random() < 0.35 else "completed")
            pay_status = "refunded" if is_cancelled else "paid"
            b_code = f"PKQ-{day_dt.strftime('%m%d')}-{rng.randint(10000, 99999)}"
            start_t = ev_time + timedelta(minutes=20)
            end_t = start_t + timedelta(hours=dur)
            pay_method = rng.choices(["upi", "card", "wallet", "fastag_sim"], weights=[54, 22, 14, 10])[0]

            booking = Booking(
                booking_code=b_code,
                user_id=u.id,
                facility_id=fac.id,
                slot_id=slot.id,
                vehicle_number=u.vehicle_number or "DL 3C AB 4412",
                vehicle_type=u.vehicle_type,
                start_time=start_t,
                end_time=end_t,
                duration_hours=dur,
                hourly_rate_applied=rate,
                subtotal_amount=subtotal,
                platform_fee=fee,
                discount_amount=discount,
                total_amount=total_amt,
                status=status_str,
                payment_status=pay_status,
                qr_payload=_make_qr_payload(b_code, fac.name, slot.slot_code, u.vehicle_number or "DL 3C AB 4412", start_t, end_t),
                cancellation_reason=rng.choice(["Schedule changed", "Found alternative", "Traffic delay"]) if is_cancelled else None,
                is_repeat_booking=is_repeat,
                experiment_variant=rng.choice(["control", "treatment"]),
                is_synthetic=True,
                created_at=ev_time + timedelta(seconds=120),
                cancelled_at=(ev_time + timedelta(minutes=18)) if is_cancelled else None,
            )
            pending_bookings.append((booking, sess_id, pay_method, is_cancelled, prior_cnt, ev_time, total_amt, dur))
            bookings_created += 1

    # Single batched flush for all historical bookings (10x faster over TLS to Neon Postgres)
    db.add_all([item[0] for item in pending_bookings])
    db.flush()

    tx_batch: list[Transaction] = []
    for booking, sess_id, pay_method, is_cancelled, prior_cnt, ev_time, total_amt, dur in pending_bookings:
        tx_batch.append(
            Transaction(
                booking_id=booking.id,
                user_id=booking.user_id,
                facility_id=booking.facility_id,
                amount=total_amt,
                currency="INR",
                payment_method=pay_method,
                transaction_ref=f"TXN-SIM-{booking.id:05d}-{rng.randint(100,999)}",
                status="refunded" if is_cancelled else "completed",
                is_simulated=True,
                created_at=ev_time + timedelta(seconds=125),
            )
        )
        events_batch.append(
            AnalyticsEvent(
                event_name="booking_completed",
                user_id=booking.user_id,
                session_id=sess_id,
                facility_id=booking.facility_id,
                booking_id=booking.id,
                properties={"total_amount": total_amt, "duration_hours": dur},
                is_synthetic=True,
                created_at=ev_time + timedelta(seconds=120),
            )
        )
        events_batch.append(
            AnalyticsEvent(
                event_name="payment_completed",
                user_id=booking.user_id,
                session_id=sess_id,
                facility_id=booking.facility_id,
                booking_id=booking.id,
                properties={"amount": total_amt, "method": pay_method},
                is_synthetic=True,
                created_at=ev_time + timedelta(seconds=126),
            )
        )
        if booking.is_repeat_booking:
            events_batch.append(
                AnalyticsEvent(
                    event_name="repeat_booking",
                    user_id=booking.user_id,
                    session_id=sess_id,
                    facility_id=booking.facility_id,
                    booking_id=booking.id,
                    properties={"prior_bookings": prior_cnt},
                    is_synthetic=True,
                    created_at=ev_time + timedelta(seconds=128),
                )
            )
        if is_cancelled:
            events_batch.append(
                AnalyticsEvent(
                    event_name="booking_cancelled",
                    user_id=booking.user_id,
                    session_id=sess_id,
                    facility_id=booking.facility_id,
                    booking_id=booking.id,
                    properties={"reason": booking.cancellation_reason},
                    is_synthetic=True,
                    created_at=ev_time + timedelta(minutes=18),
                )
            )
    db.bulk_save_objects(tx_batch)

    # Ensure demo_customer (Aarav Mehta) has 1 active confirmed QR pass + 2 past completed bookings right away!
    cyberhub = facilities[0]
    aerocity = facilities[1]
    ev_slot = next((s for s in facility_slots_map[cyberhub.id] if s.slot_type == "ev"), facility_slots_map[cyberhub.id][0])
    ev_slot.status = "reserved"
    upcoming_start = now + timedelta(minutes=30)
    upcoming_end = upcoming_start + timedelta(hours=3)
    demo_code = "PKQ-LIVE-2026A"
    demo_active_booking = Booking(
        booking_code=demo_code,
        user_id=demo_customer.id,
        facility_id=cyberhub.id,
        slot_id=ev_slot.id,
        vehicle_number=demo_customer.vehicle_number or "HR 26 EV 9042",
        vehicle_type="EV",
        start_time=upcoming_start,
        end_time=upcoming_end,
        duration_hours=3.0,
        hourly_rate_applied=round(cyberhub.base_hourly_rate * ev_slot.price_multiplier, 2),
        subtotal_amount=round(cyberhub.base_hourly_rate * ev_slot.price_multiplier * 3.0, 2),
        platform_fee=12.0,
        discount_amount=20.0,
        total_amount=round(cyberhub.base_hourly_rate * ev_slot.price_multiplier * 3.0 + 12.0 - 20.0, 2),
        status="confirmed",
        payment_status="paid",
        qr_payload=_make_qr_payload(demo_code, cyberhub.name, ev_slot.slot_code, "HR 26 EV 9042", upcoming_start, upcoming_end),
        is_repeat_booking=True,
        is_synthetic=True,
        created_at=now - timedelta(hours=1),
    )
    db.add(demo_active_booking)
    db.flush()
    db.add(
        Transaction(
            booking_id=demo_active_booking.id,
            user_id=demo_customer.id,
            facility_id=cyberhub.id,
            amount=demo_active_booking.total_amount,
            currency="INR",
            payment_method="upi",
            transaction_ref="TXN-DEMO-2026A",
            status="completed",
            is_simulated=True,
            created_at=now - timedelta(hours=1),
        )
    )

    # Past booking for Aarav at Aerocity
    aero_slot = facility_slots_map[aerocity.id][1]
    past_start = now - timedelta(days=4, hours=5)
    past_end = past_start + timedelta(hours=4)
    demo_past_code = "PKQ-PAST-2026B"
    demo_past_booking = Booking(
        booking_code=demo_past_code,
        user_id=demo_customer.id,
        facility_id=aerocity.id,
        slot_id=aero_slot.id,
        vehicle_number="HR 26 EV 9042",
        vehicle_type="EV",
        start_time=past_start,
        end_time=past_end,
        duration_hours=4.0,
        hourly_rate_applied=138.0,
        subtotal_amount=552.0,
        platform_fee=12.0,
        discount_amount=0.0,
        total_amount=564.0,
        status="completed",
        payment_status="paid",
        qr_payload=_make_qr_payload(demo_past_code, aerocity.name, aero_slot.slot_code, "HR 26 EV 9042", past_start, past_end),
        is_repeat_booking=False,
        is_synthetic=True,
        created_at=past_start - timedelta(hours=2),
    )
    db.add(demo_past_booking)
    db.flush()
    db.add(
        Transaction(
            booking_id=demo_past_booking.id,
            user_id=demo_customer.id,
            facility_id=aerocity.id,
            amount=564.0,
            currency="INR",
            payment_method="fastag_sim",
            transaction_ref="TXN-DEMO-2026B",
            status="completed",
            is_simulated=True,
            created_at=past_start - timedelta(hours=2),
        )
    )

    db.bulk_save_objects(events_batch)

    # 6. Initial Pricing Audit Log sample
    db.add(
        PricingAuditLog(
            facility_id=cyberhub.id,
            changed_by_user_id=demo_operator.id,
            previous_rate=75.0,
            new_rate=80.0,
            source="ai_recommendation",
            rationale="Baseline calibration aligned with CyberHub weekday peak utilization (>88%).",
            created_at=now - timedelta(days=2),
        )
    )

    # 7. Seed 3 Comprehensive A/B Experiments (clearly labeled simulated data)
    experiments = [
        Experiment(
            key="exp_dynamic_pricing",
            name="Experiment 1: Fixed Pricing vs AI-Recommended Dynamic Pricing",
            status="completed",
            hypothesis=(
                "Replacing static hourly tariffs with ParkIQ's demand-elasticity dynamic pricing (capped at ±35% fairness guardrails) "
                "will increase Revenue per Available Slot (RevPAS) by >=10% during peak & off-peak windows without increasing booking cancellations by >1.5 pp."
            ),
            control_name="Fixed Static Tariff",
            control_description="Facilities keep static all-day hourly tariffs regardless of predicted congestion or slack hours.",
            treatment_name="AI Dynamic Pricing Engine",
            treatment_description="Hourly pricing adjusts dynamically within fairness guardrails using 3-hour occupancy forecasts and elasticity.",
            primary_metric_name="Daily Revenue per Available Slot (RevPAS)",
            primary_metric_type="continuous",
            primary_metric_unit="₹",
            secondary_metrics=[
                {"name": "Search-to-Booking Conversion", "control": "24.8%", "treatment": "24.3%", "lift": "-2.0%", "p_value": 0.312, "status": "Neutral (Guardrail Passed)"},
                {"name": "Average Occupancy Rate", "control": "64.2%", "treatment": "68.9%", "lift": "+7.3%", "p_value": 0.004, "status": "Significant Positive"},
                {"name": "Cancellation Rate", "control": "9.4%", "treatment": "9.7%", "lift": "+0.3 pp", "p_value": 0.481, "status": "Neutral (Guardrail Passed)"},
                {"name": "Average Booking Value (ABV)", "control": "₹214", "treatment": "₹239", "lift": "+11.7%", "p_value": 0.0002, "status": "Significant Positive"},
            ],
            sample_size_assumptions={
                "randomization_unit": "Facility-Day Cluster (Matched Pair Switchback)",
                "baseline_value": "₹412 / slot / day",
                "mde_target": "+8.0% relative lift",
                "alpha": 0.05,
                "power": 0.80,
                "required_per_arm": 1400,
                "actual_duration_days": 21,
            },
            control_sample_size=1680,
            treatment_sample_size=1680,
            control_conversions=None,
            treatment_conversions=None,
            control_mean=412.40,
            control_std=148.50,
            treatment_mean=468.90,
            treatment_std=162.20,
            traffic_split_treatment=0.5,
            duration_days=21,
            daily_trend=[
                {"day": f"Day {d}", "control": round(405 + math.sin(d / 2.2) * 18 + (d % 3) * 4, 1), "treatment": round(458 + math.sin(d / 2.2) * 20 + d * 0.8, 1)}
                for d in range(1, 22)
            ],
            guardrail_metrics=[
                {"metric": "Booking Cancellation Rate", "threshold": "< +1.5 pp", "observed": "+0.3 pp", "passed": True},
                {"metric": "Customer App Rating", "threshold": ">= 4.4 ★", "observed": "4.68 ★", "passed": True},
                {"metric": "Price Fairness Cap Compliance", "threshold": "100%", "observed": "100%", "passed": True},
            ],
            product_decision=(
                "SHIP TO 100% OF ELIGIBLE HUBS (with opt-in operator guardrails). "
                "Treatment delivered +13.7% RevPAS lift (₹468.9 vs ₹412.4, p < 0.0001) while maintaining conversion neutrality and passing every cancellation guardrail."
            ),
            is_simulated=True,
        ),
        Experiment(
            key="exp_personalized_recs",
            name="Experiment 2: Standard Search vs Personalized AI Parking Recommendations",
            status="completed",
            hypothesis=(
                "Ranking search results using ParkIQ's multi-factor AI Personalization Score (predicted arrival availability, EV/covered preference match, and corridor price value) "
                "instead of pure straight-line distance will increase Search-to-Booking Conversion Rate by >=12% relative lift."
            ),
            control_name="Standard Distance Sort",
            control_description="Search results ordered purely by nearest distance from user location without availability forecasting or amenity affinity.",
            treatment_name="Personalized AI Recommendations",
            treatment_description="Top-3 'Recommended for You' cards ranked by predicted arrival availability, EV/amenity match, and explainable AI badges.",
            primary_metric_name="Search-to-Booking Conversion Rate",
            primary_metric_type="proportion",
            primary_metric_unit="%",
            secondary_metrics=[
                {"name": "Median Time-to-Book", "control": "142 sec", "treatment": "96 sec", "lift": "-32.4%", "p_value": 0.0001, "status": "Significant Positive"},
                {"name": "Listing CTR (Top 3 Results)", "control": "58.2%", "treatment": "71.6%", "lift": "+23.0%", "p_value": 0.0001, "status": "Significant Positive"},
                {"name": "14-Day Repeat Booking Rate", "control": "31.4%", "treatment": "37.8%", "lift": "+20.4%", "p_value": 0.0018, "status": "Significant Positive"},
                {"name": "Zero-Availability Bounce Rate", "control": "14.6%", "treatment": "6.1%", "lift": "-58.2%", "p_value": 0.0001, "status": "Significant Positive"},
            ],
            sample_size_assumptions={
                "randomization_unit": "Unique Logged-In Customer (User-ID Sticky Hash)",
                "baseline_value": "21.8% Search-to-Booking",
                "mde_target": "+10.0% relative lift (+2.18 pp)",
                "alpha": 0.05,
                "power": 0.80,
                "required_per_arm": 4120,
                "actual_duration_days": 21,
            },
            control_sample_size=4850,
            treatment_sample_size=4890,
            control_conversions=1057,
            treatment_conversions=1252,
            control_mean=21.79,
            control_std=None,
            treatment_mean=25.60,
            treatment_std=None,
            traffic_split_treatment=0.5,
            duration_days=21,
            daily_trend=[
                {"day": f"Day {d}", "control": round(21.4 + math.cos(d / 3.0) * 0.9, 2), "treatment": round(25.1 + math.cos(d / 3.0) * 0.8 + d * 0.04, 2)}
                for d in range(1, 22)
            ],
            guardrail_metrics=[
                {"metric": "Search API p95 Latency", "threshold": "< 250 ms", "observed": "168 ms", "passed": True},
                {"metric": "Avg Walking Distance Delta", "threshold": "< +180 m", "observed": "+64 m", "passed": True},
                {"metric": "Booking Cancellation Rate", "threshold": "< 10.5%", "observed": "8.4%", "passed": True},
            ],
            product_decision=(
                "SHIP AS DEFAULT DISCOVERY RANKING. "
                "Personalized AI recommendations increased Search-to-Booking conversion from 21.79% to 25.60% (+17.5% relative lift, p < 0.0001) and cut time-to-book by 32%."
            ),
            is_simulated=True,
        ),
        Experiment(
            key="exp_contextual_reminders",
            name="Experiment 3: Generic Booking Reminders vs Contextual Smart Reminders",
            status="running",
            hypothesis=(
                "Sending contextual reminders enriched with live gate directions, predicted congestion alerts, and 1-tap 1-hour session extension before expiry "
                "will increase 30-day Repeat Booking Rate by >=10% relative lift and reduce overstay friction."
            ),
            control_name="Generic Time-Based Reminder",
            control_description="Standard static push/SMS notification 30 min prior to start and 15 min before booking expiry.",
            treatment_name="Contextual AI Journey Reminders",
            treatment_description="Dynamic alerts combining optimal entry gate tip, congestion warning, QR quick-pass shortcut, and 1-tap booking extension.",
            primary_metric_name="30-Day Repeat Booking Rate",
            primary_metric_type="proportion",
            primary_metric_unit="%",
            secondary_metrics=[
                {"name": "1-Tap Session Extension Uptake", "control": "6.4%", "treatment": "14.2%", "lift": "+121.9%", "p_value": 0.0001, "status": "Significant Positive"},
                {"name": "No-Show / Late-Cancel Rate", "control": "11.2%", "treatment": "8.9%", "lift": "-20.5%", "p_value": 0.011, "status": "Significant Positive"},
                {"name": "Notification Click-Through Rate", "control": "19.8%", "treatment": "34.6%", "lift": "+74.7%", "p_value": 0.0001, "status": "Significant Positive"},
                {"name": "Notification Opt-Out Rate", "control": "1.1%", "treatment": "1.3%", "lift": "+0.2 pp", "p_value": 0.540, "status": "Neutral (Guardrail Passed)"},
            ],
            sample_size_assumptions={
                "randomization_unit": "Confirmed Booking Cohort (User-Level Sticky)",
                "baseline_value": "33.5% 30-day Repeat Rate",
                "mde_target": "+10.0% relative lift (+3.35 pp)",
                "alpha": 0.05,
                "power": 0.80,
                "required_per_arm": 2950,
                "actual_duration_days": 18,
            },
            control_sample_size=3120,
            treatment_sample_size=3145,
            control_conversions=1048,
            treatment_conversions=1189,
            control_mean=33.59,
            control_std=None,
            treatment_mean=37.81,
            treatment_std=None,
            traffic_split_treatment=0.5,
            duration_days=18,
            daily_trend=[
                {"day": f"Day {d}", "control": round(33.2 + math.sin(d / 2.5) * 1.1, 2), "treatment": round(37.1 + math.sin(d / 2.5) * 1.0 + d * 0.05, 2)}
                for d in range(1, 19)
            ],
            guardrail_metrics=[
                {"metric": "Push Notification Opt-Out", "threshold": "< 2.0%", "observed": "1.3%", "passed": True},
                {"metric": "Support Ticket Rate (Overstay)", "threshold": "< 1.5%", "observed": "0.7%", "passed": True},
                {"metric": "SMS Cost per Booking", "threshold": "< ₹1.20", "observed": "₹0.82", "passed": True},
            ],
            product_decision=(
                "RECOMMEND GRADUATING AFTER FULL 21-DAY NOVELTY CHECK. "
                "Already exceeded required power (3,145/arm) with +12.6% relative lift in 30-day repeat bookings (37.81% vs 33.59%, p = 0.0005) and 2.2x higher paid session extensions."
            ),
            is_simulated=True,
        ),
    ]
    db.add_all(experiments)
    db.commit()

    return {
        "seeded": 1,
        "facilities": len(facilities),
        "users": len(synthetic_customers) + 2,
        "bookings": bookings_created + 2,
        "snapshots": len(snapshots_batch),
        "events": len(events_batch),
        "experiments": len(experiments),
    }
