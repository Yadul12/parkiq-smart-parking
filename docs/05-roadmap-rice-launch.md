# Product Roadmap, RICE Prioritization & Feature Launch Plan

## 1. Phased Product Roadmap (Now / Next / Later)

### Phase 1 — NOW (Q1 · MVP & Marketplace Foundation — *Delivered in ParkIQ v1.0*)
- Multi-role JWT platform (Customer Discovery, Operator Command, Product Admin).
- Interactive OpenStreetMap hub discovery with simulated availability, filters & QR booking passes.
- Explainable AI personalized ranking + 24–48h occupancy forecasting + elasticity-based dynamic pricing studio with fairness caps.
- Full SQL + Pandas Product Analytics suite (7-event funnel, DAU/WAU, retention cohorts, RevPAS) & A/B Experimentation Lab.

### Phase 2 — NEXT (Q2 · Hardware Integration & Habit Loop Acceleration)
- **Live ANPR / FASTag Boom-Barrier Webhook Ingestion:** Transition from simulated availability to real-time barrier entry/exit counters across 50 pilot NCR & Bengaluru facilities.
- **Contextual Smart Reminders & 1-Tap Session Extension:** Push/WhatsApp reminders 20 min before arrival (gate guidance) and 15 min before expiry (1-tap extend), scaling Experiment #3 winning variant.
- **Corporate Monthly Commuter Passes & EV Charging Bundle:** Recurring auto-debit commuter subscriptions for DLF CyberHub, Golf Course Road, and Manyata Tech Park.
- **Automated Yield Autopilot:** Allow operators to enable scheduled dynamic pricing bands with Slack/WhatsApp exception alerts.

### Phase 3 — LATER (Q3–Q4 · Ecosystem Scale & Predictive Mobility Network)
- **Multi-Modal Park & Ride Bundles:** Single QR ticket combining Metro fare + Metro Park & Ride bay (DMRC / Namma Metro integration).
- **Dynamic EV Load Balancing:** Co-optimize EV bay pricing with off-peak grid electricity tariffs and charger dwell time.
- **B2B Fleet & Valet API:** White-label reservation APIs for malls, airports, hospitality concierges, and OEM in-dash infotainment systems.

---

## 2. RICE Prioritization Matrix
Scoring methodology:
- **Reach:** Estimated impacted active drivers/bookings per quarter (`1,000s` normalized scale `1–10` or quarterly user reach).
- **Impact:** `3` = Massive, `2` = High, `1` = Medium, `0.5` = Low.
- **Confidence:** `100%` (1.0) High, `80%` (0.8) Medium, `50%` (0.5) Low.
- **Effort:** Person-months across Engineering, Data Science & Design.
- **Formula:** `RICE = (Reach × Impact × Confidence) / Effort`

| Rank | Initiative | Reach (Users/Qtr) | Impact | Confidence | Effort (PM) | RICE Score | Priority Tier |
|---|---|---:|---:|---:|---:|---:|---|
| 1 | **Personalized AI Facility Recommendations** | 45,000 | 2.0 | 0.90 | 2.0 | **40,500** | P0 — Now |
| 2 | **Contextual Arrival & Expiry Reminders + 1-Tap Extend** | 38,000 | 1.5 | 0.85 | 1.5 | **32,300** | P0 — Next |
| 3 | **AI Dynamic Pricing Engine (with Fairness Caps)** | 28,000 | 3.0 | 0.85 | 3.0 | **23,800** | P0 — Now |
| 4 | **FASTag Auto-Entry & Contactless Debit Integration** | 50,000 | 2.5 | 0.80 | 4.5 | **22,222** | P1 — Next |
| 5 | **EV Charger Real-Time Bay Reservation Guarantee** | 16,000 | 2.5 | 0.85 | 2.0 | **17,000** | P1 — Now/Next |
| 6 | **Corporate Monthly Commuter Subscriptions** | 14,000 | 2.5 | 0.80 | 2.5 | **11,200** | P1 — Next |
| 7 | **Operator 7×24 Peak Heatmap & Bay Inventory Grid** | 8,000 | 2.0 | 0.95 | 1.5 | **10,133** | P0 — Now (B2B Anchor) |
| 8 | **Valet Pickup On-Demand Dispatch Tracking** | 12,000 | 1.5 | 0.70 | 2.5 | **5,040** | P2 — Later |
| 9 | **In-Car Android Auto / CarPlay Voice Discovery** | 22,000 | 1.5 | 0.55 | 4.5 | **4,033** | P2 — Later |
| 10 | **Peer-to-Peer Residential Driveway Marketplace** | 18,000 | 1.5 | 0.45 | 6.0 | **2,025** | P3 — Icebox |

*Strategic Note:* Although Operator tooling has lower direct user count than consumer features, it is classified **P0** as a marketplace supply unlock—without operator adoption of live inventory and dynamic pricing, driver conversion collapses.

---

## 3. Feature Launch Plan (GTM & Controlled Rollout)
Example Go-To-Market Blueprint for **AI Dynamic Pricing + Personalized Discovery**:

### Stage 0: Pre-Launch Readiness (T-2 Weeks)
- Complete QA verification across Customer, Operator, and Admin RBAC journeys (`pytest` + E2E browser journeys).
- Verify all 7 product analytics events flow cleanly into PostgreSQL with zero schema drift.
- Align Ops & Support playbooks on dynamic tariff fairness caps and instant cancellation refund SLAs.

### Stage 1: Internal Dogfood & Shadow Mode (Week 1)
- Run AI demand forecasting & pricing engine in **shadow mode** across 8 Delhi NCR hubs—logging recommended tariffs without exposing price deltas to customers.
- Measure Mean Absolute Percentage Error (MAPE) of 3-hour occupancy forecasts (target: `< 12% MAPE`).

### Stage 2: Controlled Pilot & A/B Experimentation (Weeks 2–4)
- **Personalized Search (Exp #2):** 50/50 user-ID sticky split across logged-in NCR commuters.
- **Dynamic Pricing (Exp #1):** Facility-day switchback across 8 hubs (4 control / 4 treatment alternating) to eliminate network interference.
- Daily guardrail monitoring dashboard checked by PM + Ops Lead.

### Stage 3: Full Rollout & Marketing Activation (Weeks 5–6)
- Ship winning variants to 100% of Delhi NCR hubs.
- Launch targeted promo codes (`EVGREEN15` for EV commuters, `PARKPLUS20` for high-frequency corporate corridor users).
- Publish Operator Case Study deck showcasing simulated/pilot RevPAS uplift to accelerate enterprise mall & tech-park onboarding.

### Automated Rollback Triggers
Immediately pause or revert rollout if any of the following occur for > 4 consecutive hours:
1. Booking cancellation rate spikes by **> +2.0 pp** vs rolling 14-day baseline.
2. Search-to-booking conversion drops by **> 8% relative** without supply stock-out explanation.
3. API p95 latency exceeds **500 ms** or booking endpoint error rate exceeds **1.0%**.
