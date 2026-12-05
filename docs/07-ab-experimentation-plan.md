# A/B Experimentation Framework & Test Documentation

> **Data Integrity Notice:** All experiment results seeded in ParkIQ and summarized below use **clearly labeled simulated experimental data**, evaluated live using real frequentist statistical tests (`Two-Proportion Z-Test` and `Welch's Two-Sample t-Test`) implemented in Python (`backend/app/services/stats.py`).

---

## 1. Experimentation Philosophy & Standards
Every major pricing, ranking, or lifecycle intervention at ParkIQ follows a disciplined pre-registered A/B testing protocol:
- **Significance Threshold (α):** `0.05` (two-tailed, 95% confidence interval).
- **Statistical Power (1 - β):** Minimum `80%` to limit false negatives.
- **Sample Ratio Mismatch (SRM):** Verify 50/50 randomization balance before interpreting lift.
- **Novelty & Day-of-Week Effects:** Minimum 14–21 day run window spanning at least 2–3 full weekday/weekend commuter cycles.
- **Guardrail Enforcement:** Even a statistically significant primary metric lift is **rejected or capped** if cancellation rate, latency, or user trust guardrails degrade beyond threshold.

---

## 2. Experiment Specifications & Simulated Readouts

### Experiment 1: Fixed Pricing vs AI-Recommended Dynamic Pricing (`exp_dynamic_pricing`)
- **Hypothesis:** Replacing static hourly tariffs with ParkIQ's demand-elasticity dynamic pricing (strictly bounded within ±35% fairness caps) will increase Daily Revenue per Available Slot (RevPAS) by **≥ 10%** without raising booking cancellations by > 1.5 pp.
- **Randomization Unit:** **Facility-Day Matched-Pair Switchback** (avoids marketplace spillover / price cannibalization between users booking the same facility at the same hour).
- **Control (A):** Static all-day hourly tariffs (`n = 1,680` facility-slot-days).
- **Treatment (B):** AI Dynamic Pricing adjusting tariffs based on 3-hour occupancy forecasts and archetype elasticity (`n = 1,680` facility-slot-days).
- **Primary Metric:** Daily Revenue per Available Slot (RevPAS, continuous ₹) — evaluated via **Welch's Two-Sample t-Test**.
- **Sample Size Assumptions:** Baseline ₹412/slot/day, MDE +8% relative, α = 0.05, Power = 80%, Required ≥ 1,400/arm.
- **Simulated Outcome:**
  - Control: **₹412.40** (SD ₹148.50) vs Treatment: **₹468.90** (SD ₹162.20)
  - Relative Lift: **+13.70%** (`+₹56.50`), `p < 0.0001`, Power = 100%.
  - Guardrails: Cancellation rate `+0.3 pp` (p = 0.481, neutral — PASSED); Fairness Cap Compliance `100%`.
- **Decision:** **SHIP** to eligible NCR hubs with operator opt-in guardrails.

---

### Experiment 2: Standard Search vs Personalized AI Parking Recommendations (`exp_personalized_recs`)
- **Hypothesis:** Ranking parking results using ParkIQ's multi-factor AI Personalization Score (predicted arrival availability, EV/covered preference match, corridor price value) instead of pure straight-line distance will increase Search-to-Booking Conversion Rate by **≥ 12% relative lift**.
- **Randomization Unit:** Unique Logged-In Customer (User-ID sticky hash, 50/50 split).
- **Control (A):** Nearest-distance default sort (`n = 4,850` unique searching users; `1,057` bookings).
- **Treatment (B):** Personalized AI Top Picks + Explainable Match Badges (`n = 4,890` users; `1,252` bookings).
- **Primary Metric:** Search-to-Booking Conversion Rate (proportion %) — evaluated via **Two-Proportion Z-Test**.
- **Sample Size Assumptions:** Baseline 21.8%, MDE +10% relative (+2.18 pp), α = 0.05, Power = 80%, Required = 4,120/arm.
- **Simulated Outcome:**
  - Control: **21.79%** vs Treatment: **25.60%**
  - Relative Lift: **+17.48%** (`+3.81 pp`), `p < 0.0001`, Observed Power = 99.3%.
  - Secondary Wins: Median Time-to-Book dropped `-32.4%` (142s → 96s); Zero-Availability Bounce dropped `-58.2%`.
  - Guardrails: Search p95 latency `168 ms` (< 250 ms PASSED); Walking distance delta `+64 m` (< +180 m PASSED).
- **Decision:** **SHIP** as default discovery ranking algorithm.

---

### Experiment 3: Generic Booking Reminders vs Contextual Smart Reminders (`exp_contextual_reminders`)
- **Hypothesis:** Replacing generic time-based reminders with contextual reminders (entry gate tip, predicted peak congestion alert, QR shortcut, and 1-tap 1-hour extension) will raise 30-Day Repeat Booking Rate by **≥ 10% relative lift** and double paid session extension uptake.
- **Randomization Unit:** Confirmed Booking User Cohort (User-ID sticky, 50/50 split).
- **Control (A):** Static push/SMS reminder 30 min pre-arrival & 15 min pre-expiry (`n = 3,120`; `1,048` repeat).
- **Treatment (B):** Contextual AI Journey Reminders with 1-tap extend (`n = 3,145`; `1,189` repeat).
- **Primary Metric:** 30-Day Repeat Booking Rate (proportion %) — evaluated via **Two-Proportion Z-Test**.
- **Sample Size Assumptions:** Baseline 33.5%, MDE +10% relative (+3.35 pp), α = 0.05, Power = 80%, Required = 2,950/arm.
- **Simulated Outcome (Day 18 of 21 — Running):**
  - Control: **33.59%** vs Treatment: **37.81%**
  - Relative Lift: **+12.56%** (`+4.22 pp`), `p = 0.0005`, Observed Power = 93.7%.
  - Secondary Wins: 1-Tap Session Extension jumped `6.4% → 14.2%` (`+121.9%`); No-show/late-cancel dropped `-20.5%`.
  - Guardrails: Push opt-out `1.3%` (< 2.0% PASSED); SMS cost ₹0.82/booking (< ₹1.20 PASSED).
- **Decision:** **RECOMMEND GRADUATION** upon completion of full 21-day novelty cycle.

---

## 3. Interactive Power & Sample Size Calculator
Available live inside **Admin → A/B Experiments** (`POST /api/experiments/calculator/sample-size`), allowing PMs to model required sample size per variant and estimated runtime days for any future ParkIQ hypothesis before engineering investment.
