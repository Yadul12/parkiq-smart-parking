# User Personas & Customer Journey Map

## 1. User Personas

### Persona 1: Aarav Mehta — Daily EV Corporate Commuter *(Primary Customer)*
- **Demographics:** 29, Senior Consultant, Gurugram (commutes between Golf Course Road, CyberHub & Aerocity).
- **Vehicle:** Electric SUV (`HR 26 EV 9042`).
- **Goals:** Guarantee a covered EV charging bay before 9:30 AM rush; eliminate gate queues with contactless QR/FASTag entry; predictable monthly spend.
- **Frustrations:** Arriving at CyberHub to find EV bays occupied by petrol cars; wasting 20 minutes circling basements; surprise parking fee hikes.
- **ParkIQ Value:** Personalized EV-first recommendations, 24h occupancy forecast before leaving home, 2-tap repeat booking, instant QR pass.

### Persona 2: Meera Iyer — Weekend Mall & Airport Traveler *(Secondary Customer)*
- **Demographics:** 36, Marketing Director, South Delhi.
- **Vehicle:** Compact SUV (`DL 3C ...`).
- **Goals:** Stress-free parking at Ambience Mall / Select Citywalk on Saturday evenings or multi-day safe parking near IGI Airport Terminal 3.
- **Frustrations:** Weekend basement gridlock; unclear valet availability; fear of booking non-refundable slots if flights/plans shift.
- **ParkIQ Value:** Compare nearby hubs on map by simulated availability and walking distance, free cancellation with instant refund, promo offers.

### Persona 3: Priya Nair — Multi-Hub Parking Operations Manager *(Operator)*
- **Demographics:** 41, Regional Ops Head managing 8 commercial, mall & metro parking facilities (320+ managed bays) across Delhi NCR.
- **Goals:** Maximize Revenue per Available Slot (RevPAS), reduce off-peak idle inventory, proactively handle peak surge hours, and track maintenance bays.
- **Frustrations:** Pricing changes require guesswork and spreadsheets; no forward view of tomorrow's congestion; inability to quantify revenue impact of tariff adjustments.
- **ParkIQ Value:** Live bay command grid, 7×24 peak-hour heatmap, 24–48h occupancy forecast, explainable AI dynamic pricing with 1-click Apply and audit trail.

### Persona 4: Rohan Kapoor — Product & Growth Lead *(Product Admin)*
- **Demographics:** 32, Group Product Manager overseeing ParkIQ marketplace health.
- **Goals:** Improve search-to-booking conversion, grow DAU/WAU stickiness and W4 retention, validate monetization & personalization bets via rigorous A/B tests.
- **Frustrations:** Disconnected BI tools; lack of real-time funnel event visibility; ad-hoc before/after comparisons instead of statistically valid experiments.
- **ParkIQ Value:** Unified SQL + Pandas analytics suite (funnel, cohorts, RevPAS), live event inspector, and frequentist A/B experimentation lab with guardrail tracking.

---

## 2. End-to-End Customer Journey Map (Driver Experience)

| Stage | User Action | Emotional State | Legacy Pain Point | ParkIQ Solution | Tracked Event(s) |
|---|---|---|---|---|---|
| **1. Trigger & Discovery** | Opens app before departing for CyberHub / Mall; enters location & budget | Anxious about finding a spot on time | No visibility into open bays or real hourly rates | Interactive OpenStreetMap + radius/price/EV filters + AI Personalized Top Picks | `search_initiated` |
| **2. Evaluation & Confidence** | Compares 2–3 nearby hubs, checks photos, amenities & next-hour forecast | Cautiously evaluating trade-offs | Fear that lot will fill up during 20-min drive | Explainable AI match score + 24h occupancy forecast chart + fairness price cap | `parking_location_viewed` |
| **3. Bay Selection & Checkout** | Picks preferred EV/Covered bay, duration (2–4h), applies promo, pays digitally | Seeking speed & price transparency | Cash friction, hidden fees, slow checkout forms | 2-step checkout (UPI/FASTag Sim/Card/Wallet) with clear itemized breakdown | `booking_initiated`, `booking_completed`, `payment_completed` |
| **4. Arrival & Entry** | Arrives at facility boom barrier; flashes ParkIQ QR Pass | Relieved, expecting seamless entry | Paper ticket jams, cash queues, manual register | Scannable Express QR Pass encoding bay, vehicle & validity window | *(Gate verify endpoint)* |
| **5. Plan Change / Flexibility** | Meeting shifts or cancels before arrival | Concerned about losing money | Non-refundable pre-bookings or tedious calls | 1-click self-serve cancellation releasing bay immediately + instant refund | `booking_cancelled` |
| **6. Post-Trip & Habit Loop** | Returns next week to same office/mall corridor | Confident, habit-forming trust | Repeating full search & data entry every visit | "Book Again" 1-tap repeat flow + Contextual arrival/expiry reminders (Exp #3) | `repeat_booking` |
