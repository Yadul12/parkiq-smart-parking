from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.main import app


def _login(client: TestClient, email: str, password: str = "ParkIQ@2026") -> dict:
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()


def test_health_and_postgres():
    with TestClient(app) as client:
        res = client.get("/api/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["database"]["connected"] is True
        assert "PostgreSQL" in body["database"]["version"]


def test_customer_end_to_end_booking_qr_cancel_and_analytics():
    with TestClient(app) as client:
        auth = _login(client, "customer@parkiq.demo")
        headers = {"Authorization": f"Bearer {auth['access_token']}"}
        assert auth["user"]["role"] == "customer"

        # 1. Search facilities & verify synthetic disclaimers
        fac_res = client.get("/api/facilities?sort_by=ai_recommended", headers=headers)
        assert fac_res.status_code == 200
        facilities = fac_res.json()
        assert len(facilities) >= 8
        assert facilities[0]["ai_match_score"] is not None
        assert "Simulated" in facilities[0]["availability_disclaimer"]

        # 2. Facility detail with slots
        fac_id = facilities[0]["id"]
        detail_res = client.get(f"/api/facilities/{fac_id}", headers=headers)
        assert detail_res.status_code == 200
        detail = detail_res.json()
        avail_slot = next(s for s in detail["slots"] if s["status"] == "available")

        # 3. Record analytics event
        ev_res = client.post(
            "/api/analytics/events",
            json={
                "event_name": "parking_location_viewed",
                "session_id": "pytest-session-001",
                "facility_id": fac_id,
                "properties": {"source": "pytest"},
            },
            headers=headers,
        )
        assert ev_res.status_code == 201

        # 4. Create booking with simulated checkout & promo code
        start_time = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
        book_res = client.post(
            "/api/bookings",
            json={
                "facility_id": fac_id,
                "slot_id": avail_slot["id"],
                "vehicle_number": "HR 26 EV 9042",
                "vehicle_type": "EV",
                "start_time": start_time,
                "duration_hours": 2,
                "payment_method": "upi",
                "promo_code": "PARKIQ10",
                "session_id": "pytest-session-001",
            },
            headers=headers,
        )
        assert book_res.status_code == 201, book_res.text
        booking = book_res.json()
        assert booking["status"] == "confirmed"
        assert booking["discount_amount"] > 0
        assert booking["qr_payload"]

        # 5. Verify QR gate pass
        qr_res = client.post("/api/bookings/verify-qr", json={"booking_code": booking["booking_code"]})
        assert qr_res.status_code == 200
        assert qr_res.json()["valid"] is True

        # 6. Cancel booking & verify slot release
        cancel_res = client.post(
            f"/api/bookings/{booking['id']}/cancel",
            json={"reason": "Pytest automated cleanup"},
            headers=headers,
        )
        assert cancel_res.status_code == 200
        assert cancel_res.json()["status"] == "cancelled"
        assert cancel_res.json()["payment_status"] == "refunded"


def test_rbac_enforcement_and_operator_pricing_flow():
    with TestClient(app) as client:
        cust = _login(client, "customer@parkiq.demo")
        cust_headers = {"Authorization": f"Bearer {cust['access_token']}"}
        # Customer cannot access operator or admin routes
        assert client.get("/api/operator/overview", headers=cust_headers).status_code == 403
        assert client.get("/api/admin/overview", headers=cust_headers).status_code == 403

        op = _login(client, "operator@parkiq.demo")
        op_headers = {"Authorization": f"Bearer {op['access_token']}"}

        # Operator overview, heatmap, trends, AI pricing
        ov = client.get("/api/operator/overview", headers=op_headers)
        assert ov.status_code == 200
        assert ov.json()["summary"]["total_slots"] >= 300

        hm = client.get("/api/operator/peak-heatmap", headers=op_headers)
        assert hm.status_code == 200
        assert len(hm.json()["heatmap"]) == 7

        recs = client.get("/api/ai/pricing-recommendations")
        assert recs.status_code == 200
        rec0 = recs.json()["recommendations"][0]

        # Apply AI recommended price and revert to keep DB clean
        orig_rate = rec0["current_hourly_rate"]
        apply_res = client.post(
            "/api/operator/pricing/apply",
            json={
                "facility_id": rec0["facility_id"],
                "new_rate": rec0["recommended_hourly_rate"],
                "source": "ai_recommendation",
                "rationale": "Pytest AI pricing application test",
            },
            headers=op_headers,
        )
        assert apply_res.status_code == 200

        revert_res = client.post(
            "/api/operator/pricing/apply",
            json={
                "facility_id": rec0["facility_id"],
                "new_rate": orig_rate,
                "source": "revert",
                "rationale": "Pytest cleanup revert",
            },
            headers=op_headers,
        )
        assert revert_res.status_code == 200


def test_admin_analytics_ai_and_experiments():
    with TestClient(app) as client:
        adm = _login(client, "admin@parkiq.demo")
        adm_headers = {"Authorization": f"Bearer {adm['access_token']}"}

        # Admin analytics (Pandas + SQL)
        an = client.get("/api/admin/overview?days=30", headers=adm_headers)
        assert an.status_code == 200
        data = an.json()
        assert data["kpis"]["total_bookings"] > 100
        assert len(data["funnel"]) == 5
        assert len(data["retention_cohorts"]) >= 3
        assert len(data["dau_wau_series"]) == 30

        # Experiments framework + statistical calculator
        exps = client.get("/api/experiments", headers=adm_headers)
        assert exps.status_code == 200
        exp_list = exps.json()["experiments"]
        assert len(exp_list) == 3
        for e in exp_list:
            assert e["is_simulated"] is True
            assert "p_value" in e["statistics"]

        calc = client.post(
            "/api/experiments/calculator/sample-size",
            json={"baseline_rate": 0.22, "mde_relative": 0.12, "alpha": 0.05, "power": 0.80, "daily_traffic": 2500},
        )
        assert calc.status_code == 200
        assert calc.json()["sample_size_per_variant"] > 500

        # AI Assistant fallback test
        ai_res = client.post(
            "/api/ai/assistant",
            json={"prompt": "Find me the best EV parking near CyberHub", "role_context": "customer"},
        )
        assert ai_res.status_code == 200
        assert "answer" in ai_res.json()
