# ParkIQ — Product Requirements Document (PRD)

**Product:** ParkIQ — AI-Powered Smart Parking Discovery, Booking & Demand Intelligence Platform  
**Owner:** Product Management (Park+ Product Portfolio Showcase)  
**Version:** 1.0 (Production MVP)  
**Status:** Implemented & Verified  
**Target Market:** Indian Tier-1 Metropolitan Mobility Hubs (Initial Launch Footprint: Delhi NCR — Gurugram & New Delhi)

---

## 1. Executive Summary
Urban drivers in Indian metropolitan corridors spend an average of **18–26 minutes per trip** cruising for available parking near corporate hubs, shopping malls, airports, and metro interchanges. Simultaneously, parking lot operators manage high-value urban real estate with **static all-day tariffs**, opaque utilization visibility, and zero demand forecasting—leaving **22–38% of slot-hours unmonetized** during off-peak periods while triggering severe entry congestion during peaks.

**ParkIQ** is a two-sided smart parking and demand intelligence platform designed to solve both halves of the marketplace:
1. **For Drivers (Customer App):** Interactive map discovery, clearly labeled simulated availability visibility, AI-personalized facility recommendations, transparent upfront pricing, instant bay reservation with simulated digital checkout, and QR-based express barrier confirmation.
2. **For Parking Operators (Operator Command):** Live simulated occupancy monitoring, interactive bay-level inventory controls, 7×24 peak-hour heatmaps, 24–48 hour AI demand forecasting, and an explainable dynamic pricing studio with fairness guardrails and 1-click audit-logged tariff execution.
3. **For Product & Growth Leadership (Admin Suite):** Real-time SQL + Pandas product analytics (acquisition-to-booking funnel, DAU/WAU, weekly retention cohorts, ABV, RevPAS), live event stream inspection, and a frequentist A/B experimentation lab.

---

## 2. Strategic Objectives & Success Criteria

| Pillar | Objective | Target MVP Benchmark (Simulated / Pilot) |
|---|---|---|
| **Driver Discovery** | Reduce parking search uncertainty and time-to-book | ≥ 24% Search-to-Booking CVR; < 100s median time-to-book |
| **Marketplace Retention** | Drive habitual repeat pre-booking among commuters | ≥ 35% 30-day Repeat Booking Rate; ≥ 30% W1 cohort retention |
| **Supply Monetization** | Increase operator yield without hurting driver trust | +10–15% Revenue per Available Slot (RevPAS) via AI dynamic pricing |
| **Trust & Reliability** | Maintain transparent pricing & low booking friction | < 10% Booking Cancellation Rate; 100% fairness cap compliance |
| **Data Integrity** | Strictly separate demo/simulated telemetry from real IoT feeds | 100% UI surfaces displaying explicit synthetic/simulated badges |

---

## 3. Scope & Non-Goals

### In Scope (v1.0)
- Role-Based Access Control (JWT Auth) across **Customer**, **Parking Operator**, and **Product Admin**.
- Full PostgreSQL relational schema (`users`, `parking_facilities`, `parking_slots`, `bookings`, `transactions`, `occupancy_snapshots`, `analytics_events`, `pricing_audit_logs`, `experiments`).
- OpenStreetMap (Leaflet + CARTO Voyager) interactive map with dynamic availability/price pins and radius filtering.
- End-to-end reservation, bay picker, promo validation, simulated checkout, scannable QR pass generation, simulated boom-barrier verification, cancellation with refund, and 1-click repeat booking.
- AI Demand Forecast (24–48h with confidence bands), Explainable Personalized Recommendations, Dynamic Pricing Engine with fairness bounds, and AI Strategist Chat (Gemini 4 Hydrogen / OpenAI with deterministic quantitative fallback).
- Live product analytics ingestion for all 7 taxonomy events + Pandas cohort & funnel computation.
- A/B Experimentation module covering 3 core growth/monetization hypotheses with live SciPy statistical significance and interactive sample-size calculator.

### Non-Goals (Out of Scope for v1.0)
- Physical ANPR camera / ultrasonic IoT bay sensor hardware integration (explicitly modeled as simulated telemetry in v1.0).
- Live RBI-regulated payment gateway / NPCI UPI settlement (modeled as clearly labeled simulated checkout).
- Automated physical FASTag wallet debiting with NHAI/IHMCL switch.

---

## 4. Core Product Modules

### 4.1 Customer Application
- **Map & List Split Discovery:** Synchronized OpenStreetMap pin selection, search by keyword/zone/city, hub anchor selector, max price slider, radius slider, amenity filters (EV Fast Charging, Covered, Valet, Metro Connected), and multi-criteria sorting.
- **Personalized AI Picks:** Top-3 ranked recommendations with explicit score breakdown (Availability 35%, Price Value 25%, Proximity 25%, Personalization 15%) and plain-English explainability.
- **Facility Detail & Forecast:** Architectural gallery, operating hours, fairness price cap disclosure, 24h predicted occupancy chart, and direct bay selection.
- **Checkout & QR Pass:** 2-step checkout (Bay & Duration → Simulated Payment & Promo) issuing a scannable QR code pass and simulated gate verification.

### 4.2 Operator Dashboard
- **Live Simulated Telemetry:** Real-time counts of total, occupied, reserved, available, and maintenance bays across 8 NCR hubs.
- **Bay Inventory Controls:** Click-to-cycle bay status (`available → occupied → maintenance`) persisted in PostgreSQL, plus live capacity addition (`Add Bay`).
- **Peak-Hour Heatmap & Revenue Trends:** 14-day revenue vs booking trend chart + 7-day × 24-hour demand intensity grid.
- **AI Demand & Pricing Studio:** Interactive 24h/48h forecast chart with 80% peak threshold line, explainable pricing recommendations with elasticity factors, 1-click Apply/Revert, and immutable PostgreSQL audit log.

### 4.3 Product Admin & Experimentation Suite
- **Executive Overview:** Total users, bookings, GBV, ABV, RevPAS, conversion rate, cancellation rate, repeat booking rate, and hub-by-hub scorecard.
- **Product Analytics:** 5-step acquisition-to-booking funnel with step drop-offs, DAU/WAU stickiness time series, 6-week Pandas retention cohort heatmap, and live filterable event stream inspector.
- **A/B Experiments Lab:** Full statistical readouts for 3 experiments (Dynamic Pricing, Personalized Search, Contextual Reminders) + interactive power/sample-size calculator.

---

## 5. Data Integrity & Ethical AI Guardrails
1. **No False Live Claims:** Every availability indicator, map legend, telemetry pulse, checkout screen, and experiment panel displays an explicit **Simulated / Synthetic Data** label.
2. **Fairness Price Caps:** Dynamic pricing recommendations are strictly clamped between facility `min_hourly_rate` and `max_hourly_rate` (maximum ±35% guardrail) to prevent predatory surge pricing.
3. **Explainable AI First:** Every ranking and tariff recommendation exposes structured human-readable drivers rather than opaque black-box scores.

---

## 6. Key Risks & Mitigations
| Risk | Severity | Mitigation |
|---|---|---|
| Driver backlash to dynamic surge rates | High | Enforce strict corridor fairness caps, highlight off-peak discounts, and monitor cancellation guardrails (< +1.5 pp). |
| Cold-start occupancy forecast error for new lots | Medium | Blend archetype priors (`corporate_hub`, `mall`, `airport`, `metro`, `high_street`) with empirical observations using weighted decay. |
| LLM API unavailability or latency spikes | Medium | Decouple core forecasting/pricing math in deterministic Python/Pandas; treat Gemini/OpenAI strictly as an optional narrative layer with instant fallback. |
| Double-booking race condition on scarce bays | High | Enforce slot availability check inside transactional PostgreSQL booking creation with HTTP 409 conflict handling. |
