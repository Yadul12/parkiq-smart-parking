# User Stories, Acceptance Criteria & System Requirements

## 1. Epics & User Stories with Gherkin Acceptance Criteria

### Epic A: Customer Discovery & AI Recommendations
- **US-101 (Interactive Map & Filtering):** *As a driver, I want to search parking hubs by zone, max distance, max hourly price, and amenities on an interactive map so I can quickly find a suitable facility.*
  - **Given** I am signed in as a Customer on the Discover view  
  - **When** I filter by `EV Fast Charging`, set max price to `₹120/hr`, and choose anchor `CyberHub, Gurugram`  
  - **Then** both the card list and OpenStreetMap markers update dynamically, displaying simulated free bay counts, distance in km, and a `search_initiated` event is logged to PostgreSQL.

- **US-102 (Explainable AI Recommendations):** *As an EV commuter, I want personalized parking recommendations with clear reasons why each hub was chosen so I can trust the ranking.*
  - **Given** my profile vehicle type is `EV` and preferred amenities include `Covered`  
  - **When** the AI Picks strip loads  
  - **Then** facilities with EV charging and high predicted arrival availability rank higher, showing a numeric AI Match % and human-readable explanation factors.

### Epic B: Booking, Simulated Payment, QR Pass & Cancellation
- **US-201 (End-to-End Bay Reservation & QR Pass):** *As a driver, I want to pick a specific open bay, pay via simulated UPI/FASTag, and immediately receive a scannable QR confirmation pass.*
  - **Given** I select an available bay (`EV-01`) at DLF CyberHub for 2 hours and apply promo `PARKIQ10`  
  - **When** I complete simulated checkout  
  - **Then** the bay status transitions to `reserved` in PostgreSQL, a Transaction record is persisted, `booking_completed` and `payment_completed` events are recorded, and a valid scannable QR pass is displayed.

- **US-202 (Self-Serve Cancellation & Slot Release):** *As a driver whose plans changed, I want to cancel an active booking and release the slot immediately.*
  - **Given** I have an active `confirmed` booking in My Bookings  
  - **When** I click `Cancel`  
  - **Then** the booking status changes to `cancelled`, payment status updates to `refunded`, the reserved bay returns to `available`, and a `booking_cancelled` analytics event is logged.

### Epic C: Operator Live Ops & AI Dynamic Pricing
- **US-301 (Interactive Bay Inventory Management):** *As a parking operator, I want to toggle bay statuses (Available / Occupied / Maintenance) and add new bays so facility capacity stays accurate.*
  - **Given** I am authenticated with role `operator`  
  - **When** I click a bay tile or submit the `Add Bay` form  
  - **Then** PostgreSQL persists the updated status or new slot immediately and recalculates live simulated occupancy across dashboards.

- **US-302 (Apply AI Pricing Recommendation with Guardrails):** *As a parking operator, I want to inspect demand forecasts and apply AI-recommended hourly rates within fairness caps while retaining an audit trail.*
  - **Given** ParkIQ AI recommends adjusting a facility rate based on >80% 3-hour demand forecast  
  - **When** I click `Apply ₹X/hr`  
  - **Then** the backend validates the rate is within `[min_hourly_rate, max_hourly_rate]`, updates the facility tariff, writes a `PricingAuditLog` entry, and immediately reflects the new tariff in Customer Discovery.

### Epic D: Product Admin Analytics & A/B Experimentation
- **US-401 (Funnel, Cohorts & Live Event Stream):** *As a Product Admin, I want to inspect real-time conversion funnels, DAU/WAU, weekly retention cohorts, and raw ingested events.*
  - **Given** I am signed in with role `admin`  
  - **When** I open Product Analytics and toggle `Live User Events Only`  
  - **Then** I see real user events generated from the Customer App alongside SQL+Pandas computed KPIs.

- **US-402 (Statistical A/B Evaluation & Power Calculator):** *As a Product Admin, I want to review A/B experiments with exact p-values, 95% confidence intervals, guardrails, and calculate sample sizes for upcoming tests.*
  - **Given** I open the A/B Experiments Lab  
  - **When** I inspect Experiments 1–3 or change inputs in the Sample Size Calculator  
  - **Then** the FastAPI statistical engine computes exact Z/t statistics, p-values, observed power, and required sample size per arm while clearly labeling simulated experiment datasets.

---

## 2. Functional Requirements Matrix

| ID | Category | Requirement |
|---|---|---|
| FR-01 | Authentication | JWT Bearer auth with bcrypt password hashing; RBAC enforcement (`customer`, `operator`, `admin`) returning HTTP 403 on unauthorized role access. |
| FR-02 | Discovery | Filterable facility catalog (`q`, `city`, `max_price`, `max_distance_km`, `amenity`, `sort_by`) with Haversine distance calculation. |
| FR-03 | Booking Engine | Transactional slot reservation, promo validation (`PARKIQ10`, `EVGREEN15`, `PARKPLUS20`), repeat-booking detection, QR payload generation, and gate verify API. |
| FR-04 | AI Engine | 24–72h occupancy forecast with confidence intervals, multi-factor personalized scoring, elasticity pricing recommendations, peak detection, and conversational AI assistant with Gemini/OpenAI + deterministic fallback. |
| FR-05 | Operator Ops | Portfolio occupancy summary, 14–30d trend series, 7×24 occupancy heatmap, slot CRUD/status mutation, pricing apply/revert + audit trail. |
| FR-06 | Analytics | Event ingestion endpoint (`POST /api/analytics/events`) for 7 taxonomy events; Pandas computation of funnel, DAU/WAU, retention cohorts, GBV, ABV, RevPAS. |
| FR-07 | Experimentation | Persistent experiment metadata + real frequentist statistical tests (`two_proportion_z_test`, `welch_t_test_summary`, `calculate_required_sample_size`). |

---

## 3. Non-Functional Requirements (NFRs)

| Category | Target Specification | Implementation Detail |
|---|---|---|
| **Performance** | p95 API latency < 250ms for discovery & booking; < 600ms for Pandas analytics | Indexed PostgreSQL columns (`facility_id`, `created_at`, `event_name`, `session_id`), pooled SQLAlchemy connections. |
| **Security** | No plaintext credentials; strict role checks; input validation | `bcrypt` salted hashing, signed HS256 JWTs, Pydantic v2 strict schema validation, parameterized ORM queries preventing SQLi. |
| **Reliability & Graceful Degradation** | Zero crash if LLM keys are absent or external AI API fails | Automatic fallback to ParkIQ Quantitative Intelligence Engine with transparent status disclosure. |
| **Data Integrity** | Explicit labeling of all synthetic/simulated data | Mandatory UI banners, API `disclaimer` fields, and `is_synthetic` database flags on seeded vs live records. |
| **Maintainability & Deployment** | Container-ready modular full-stack codebase | Separate FastAPI routers/services, typed React/TS modules, `Dockerfile`s, `docker-compose.yml`, and automated `pytest` suite. |
