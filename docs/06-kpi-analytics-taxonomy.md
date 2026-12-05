# Product KPI Framework & Analytics Event Taxonomy

## 1. North Star Metric & KPI Tree

### North Star Metric (NSM)
> **Verified Pre-Booked Parking Hours per Week**  
> *Why:* Captures both sides of the marketplace simultaneously—proving drivers trust ParkIQ enough to pre-book multi-hour stays while operators monetize sustained bay utilization rather than one-off low-value lookups.

### Supporting KPI Hierarchy

| Category | Metric | Formula / Definition | Target Direction | Primary Owner |
|---|---|---|---|---|
| **Acquisition & Engagement** | **DAU / WAU & Stickiness** | Unique active users (1d / rolling 7d); `DAU / WAU` | ↑ Maximize (Target ≥ 35%) | Growth PM |
| **Activation & Funnel** | **Search-to-Pay Conversion Rate** | `Unique Sessions(payment_completed) / Unique Sessions(search_initiated)` | ↑ Maximize (Target ≥ 25%) | Consumer PM |
| **Monetization** | **Gross Booking Value (GBV)** | `SUM(total_amount)` for non-cancelled bookings | ↑ Maximize | Business Lead |
| **Monetization** | **Average Booking Value (ABV)** | `GBV / Count(non-cancelled bookings)` | ↑ Optimize via duration & EV/VIP mix | Consumer PM |
| **Supply Efficiency** | **Revenue per Available Slot (RevPAS)** | `GBV / Total Managed Slots` (over period) | ↑ Maximize (+12% via AI pricing) | Operator PM |
| **Supply Efficiency** | **Average Occupancy Rate** | `(Occupied + Reserved Slots) / Total Slots` | Optimize (65%–85% sweet spot) | Operator PM |
| **Retention** | **Weekly Cohort Retention (W1–W5)** | `% of Week-0 cohort completing ≥1 valid booking in Week N` | ↑ Flatten decay curve | Growth PM |
| **Retention** | **Repeat Booking Rate** | `Valid bookings by returning users / Total valid bookings` | ↑ Maximize (Target ≥ 40%) | Growth PM |
| **Guardrail** | **Cancellation Rate** | `Cancelled bookings / Total created bookings` | ↓ Keep `< 10%` | Trust & Ops |

---

## 2. Product Analytics Event Taxonomy
All 7 core customer lifecycle events are instrumented in the ParkIQ React frontend (`src/api/client.ts`) and FastAPI backend (`app/routers/bookings.py`, `app/routers/admin.py`) and stored in PostgreSQL `analytics_events`.

| # | Event Name | Trigger Condition | Ingestion Source | Key JSON `properties` | Dashboard Usage |
|---|---|---|---|---|---|
| 1 | `search_initiated` | User executes hub search, changes anchor/radius, max price, amenity, or sort order | Client (`POST /api/analytics/events`) | `query`, `max_price`, `max_distance_km`, `amenity`, `sort_by`, `results_count` | Top of Acquisition Funnel, DAU/WAU |
| 2 | `parking_location_viewed` | User opens Facility Detail modal (photos, amenities & 24h forecast) | Client (`POST /api/analytics/events`) | `facility_type`, `current_rate`, `available_slots` | Funnel Stage 2 (Search → View CTR) |
| 3 | `booking_initiated` | User launches the Booking & Bay Picker modal for a facility | Client (`POST /api/analytics/events`) | `vehicle_type`, `base_rate` | Funnel Stage 3 (Intent Rate) |
| 4 | `booking_completed` | Transactional reservation confirmed & bay locked in PostgreSQL | Backend (`POST /api/bookings`) | `total_amount`, `duration_hours`, `slot_type` | Funnel Stage 4, Booking Volume |
| 5 | `payment_completed` | Simulated payment transaction recorded (`status = completed`) | Backend (`POST /api/bookings`) | `amount`, `payment_method`, `simulated: true` | Funnel Stage 5, GBV & ABV |
| 6 | `booking_cancelled` | Customer cancels active booking & slot is released | Backend (`POST /api/bookings/{id}/cancel`) | `reason`, `refund_amount` | Cancellation Rate Guardrail |
| 7 | `repeat_booking` | Confirmed booking where customer has ≥1 prior valid booking | Backend (`POST /api/bookings`) | `prior_bookings` | Repeat Booking Rate & Habit Tracking |

### Standard Envelope Fields (Every Event Row)
- `id`: Auto-increment primary key
- `event_name`: Strictly validated enum matching the 7 taxonomy names
- `user_id`: Authenticated PostgreSQL `users.id` (nullable for anonymous sessions)
- `session_id`: Client-generated browser session UUID (`web-...`) or seeded synthetic session ID (`syn-...`)
- `facility_id`: Foreign key to `parking_facilities.id`
- `booking_id`: Foreign key to `bookings.id`
- `is_synthetic`: Boolean explicitly distinguishing seeded baseline events (`true`) from live app interactions (`false`)
- `created_at`: Timezone-aware UTC timestamp (indexed)

---

## 3. SQL + Pandas Computation Architecture
Implemented in `backend/app/services/analytics.py`:
- **Funnel:** Distinct `session_id` counts per event stage over selectable 7D/14D/30D windows with step-to-step conversion & drop-off %.
- **DAU / WAU:** Rolling 7-day unique user union vs daily unique users via Pandas date slicing.
- **Retention Cohorts:** Cohort assignment by customer `users.created_at` week merged against non-cancelled booking activity week index (`W0` through `W5`).
- **Live Event Inspector:** Real-time queryable table in the Admin UI supporting `Live User Events Only` filtering to demonstrate true end-to-end instrumentation during interviews.
