# ParkIQ — AI-Powered Smart Parking & Demand Intelligence Platform

**ParkIQ** is a full-stack, production-quality smart parking discovery, reservation, revenue optimization, product analytics, and A/B experimentation platform built to showcase senior product thinking, full-stack engineering, and applied data science for mobility & urban fintech ecosystems (tailored for **Park+**).

> **Data Integrity Guarantee:** All seeded parking facilities, occupancy availability indicators, simulated checkout transactions, historical snapshots, and A/B experiment results are **explicitly labeled as synthetic/simulated demo data** across both API responses and UI surfaces. Simulated availability is never presented as live IoT sensor data.

---

## Key Capabilities Across 3 Role-Based Experiences

### 1. Customer Application (`customer@parkiq.demo`)
- **Interactive OpenStreetMap Discovery (Leaflet + CARTO Voyager):** Color-coded availability/tariff pins, search radius overlay, instant card-to-map synchronization, and simulated availability pulse trigger.
- **Multi-Dimensional Filtering & AI Ranking:** Filter by keyword, Delhi NCR hub anchor, max hourly budget, radius, and amenities (EV Fast Charging, Covered, Valet, Metro Connected).
- **Personalized Explainable AI Recommendations:** Multi-factor ranking (Availability 35%, Price Value 25%, Proximity 25%, Personalization/EV Match 15%) with transparent human-readable rationales.
- **Facility Detail, Gallery & 24h Demand Forecast:** Custom architectural facility photos, 24-hour predicted occupancy curve, and interactive bay picker.
- **Simulated Checkout, Promo Codes & Scannable QR Pass:** Supports `PARKIQ10`, `EVGREEN15`, `PARKPLUS20`, simulated UPI / FASTag / Card / Wallet checkout, instant SVG QR confirmation pass, simulated boom-barrier verification, self-serve cancellation with refund, and 1-tap repeat booking.

### 2. Parking Operator Command Center (`operator@parkiq.demo`)
- **Live Simulated Occupancy Dashboard:** Real-time portfolio KPIs (total, occupied, reserved, available, maintenance bays, 30d revenue, RevPAS).
- **Interactive Bay Inventory Grid:** Click any bay tile to toggle `Available → Occupied → Maintenance` directly in PostgreSQL, or add new bays live.
- **Booking & Revenue Trends + 7×24 Peak-Hour Heatmap:** 14-day revenue vs booking charts and day-by-hour demand intensity matrix.
- **AI Demand Forecasting & Dynamic Pricing Studio:** 24–48h occupancy forecasts with confidence bands, explainable elasticity-based tariff recommendations bounded by fairness caps, **1-click Apply / Revert**, and an immutable PostgreSQL pricing audit log.

### 3. Product Admin, Analytics & Experimentation Lab (`admin@parkiq.demo`)
- **Executive Marketplace Overview:** Total users, bookings, GBV, ABV, RevPAS, conversion rate, cancellation rate, repeat booking rate, and location unit-economics scorecard.
- **Product Analytics Suite (SQL + Pandas):** Live ingestion of all 7 tracked events (`search_initiated`, `parking_location_viewed`, `booking_initiated`, `booking_completed`, `payment_completed`, `booking_cancelled`, `repeat_booking`), 5-stage acquisition funnel with drop-off diagnostics, rolling DAU/WAU stickiness, 6-week retention cohort heatmap, and a live filterable PostgreSQL Event Stream Inspector.
- **A/B Experimentation Framework (SciPy / Frequentist Stats):** Full analysis of 3 core experiments (Dynamic Pricing, Personalized Search, Contextual Reminders) with exact Two-Proportion Z-Tests / Welch's t-Tests, p-values, 95% CIs, guardrails, and an interactive Sample Size & Power Calculator.

### 4. ParkIQ AI Strategist (Gemini / OpenAI + Deterministic Fallback)
- Accessible from every view via **Ask ParkIQ AI**.
- Integrates the current official `google-genai` SDK (`gemini-4-hydrogen`) when `GEMINI_API_KEY` is provided (or OpenAI when `OPENAI_API_KEY` is set), and gracefully falls back to the **ParkIQ Quantitative Intelligence Engine** grounded directly in live PostgreSQL metrics when no API key is configured.

---

## Tech Stack & Architecture

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 6, TypeScript, Tailwind CSS v4, Recharts, Leaflet (OpenStreetMap), `qrcode.react`, Lucide Icons |
| **Backend** | Python FastAPI, SQLAlchemy 2.0, Pydantic v2, JWT + bcrypt RBAC |
| **Database** | PostgreSQL 16/18 (`psycopg` v3 binary driver) |
| **Data & AI** | Pandas, NumPy, SciPy (statistical inference), `google-genai` (Gemini 4 Hydrogen) + Quantitative Fallback |
| **Deployment** | Dockerfiles (Backend + Multi-Stage Nginx Frontend) & `docker-compose.yml` |

```text
parkiq/
├── backend/
│   ├── app/
│   │   ├── main.py                # FastAPI entrypoint, CORS, lifespan auto-seed
│   │   ├── models.py              # 9 PostgreSQL ORM tables
│   │   ├── auth.py                # bcrypt + JWT + RBAC guards
│   │   ├── seed.py                # Idempotent NCR synthetic dataset seeder
│   │   ├── routers/               # auth, facilities, bookings, ai, operator, admin, experiments
│   │   └── services/              # ai_engine.py, analytics.py (Pandas), stats.py (SciPy)
│   ├── tests/test_api.py          # End-to-end automated pytest suite
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── public/images/             # Bespoke architectural facility photography
│   ├── src/
│   │   ├── pages/customer/        # DiscoverPage, FacilityDetailModal, MyBookingsPage
│   │   ├── pages/operator/        # OperatorDashboard, OperatorAiPricing
│   │   ├── pages/admin/           # AdminOverview, ProductAnalytics, ExperimentsLab
│   │   └── components/            # Layout, ParkingMap, BookingModal, QrPassModal, AiConciergeModal
│   ├── nginx.conf
│   └── Dockerfile
├── docs/                          # Complete PM Documentation Portfolio (01–07)
├── docker-compose.yml
└── .env.example
```

---

## Demo Credentials (Password for All: `ParkIQ@2026`)

| Role | Name | Email | Experience |
|---|---|---|---|
| **Customer** | Aarav Mehta | `customer@parkiq.demo` | Discovery Map, AI Picks, Checkout, QR Pass, My Bookings |
| **Operator** | Priya Nair | `operator@parkiq.demo` | Live Occupancy, Bay Grid, Peak Heatmap, AI Dynamic Pricing |
| **Product Admin** | Rohan Kapoor | `admin@parkiq.demo` | Executive KPIs, Pandas Funnel/Cohorts, Event Log, A/B Lab |

*Tip:* You can also switch instantly between all 3 roles from the top navigation bar's **Demo View** toggle or create a brand-new account on the Sign-In screen.

---

## Quick Start (Local Development)

### Option A: Docker Compose (Recommended Production-Like Stack)
```bash
cp .env.example .env
docker compose up --build -d
```
- Frontend: `http://localhost:8080`
- Backend Swagger Docs: `http://localhost:8000/docs`
- PostgreSQL: `localhost:5432`

### Option B: Manual Local Setup (PostgreSQL + FastAPI + Vite)

1. **Ensure PostgreSQL is running** with database `parkiq` and user `parkiq` (password `parkiq_dev_2026`). Update `backend/.env` with your `DATABASE_URL` (and optional `GEMINI_API_KEY` or `OPENAI_API_KEY`).

2. **Start FastAPI Backend:**
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\uvicorn app.main:app --reload --port 8000
```
On first boot, FastAPI automatically creates all PostgreSQL tables and seeds 8 NCR facilities (320 bays), 58 users, 2,688 hourly occupancy snapshots, ~360 bookings/transactions, ~1,600 funnel events, and 3 A/B experiments.

3. **Start React Frontend:**
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

4. **Run Automated Tests & Production Build:**
```bash
# Backend integration tests (against live PostgreSQL)
cd backend && .\.venv\Scripts\python -m pytest -v

# Frontend TypeScript & Vite production build
cd frontend && npm run build
```

---

## Product Management Portfolio (`/docs`)
1. [01-prd.md](docs/01-prd.md) — Product Requirements Document (PRD)
2. [02-problem-opportunity.md](docs/02-problem-opportunity.md) — Problem Statement, Market Sizing & Park+ Synergy
3. [03-user-personas-journey.md](docs/03-user-personas-journey.md) — User Personas & End-to-End Customer Journey Map
4. [04-user-stories-requirements.md](docs/04-user-stories-requirements.md) — User Stories, Gherkin Acceptance Criteria, FRs & NFRs
5. [05-roadmap-rice-launch.md](docs/05-roadmap-rice-launch.md) — Product Roadmap, RICE Prioritization & GTM Launch Plan
6. [06-kpi-analytics-taxonomy.md](docs/06-kpi-analytics-taxonomy.md) — Product KPI Framework & 7-Event Analytics Taxonomy
7. [07-ab-experimentation-plan.md](docs/07-ab-experimentation-plan.md) — A/B Experimentation Design & Simulated Readouts
