"""Dashboard pages and the API pieces they use. Run: python -m pytest tests"""
import io

from fastapi.testclient import TestClient

from app import app
from db import get_db

AGENT = {"X-Agent-Key": "change-me-agent"}


def login(c, user):
    assert c.post("/api/auth/login", json={"username": user, "password": "change-me"}).status_code == 200


def new_bill(c, job, roll="21103045"):
    r = c.post("/api/bills", headers=AGENT, json={"job_id": job, "roll_no": roll,
        "items": [{"name": "Paracetamol 500mg", "qty": 10, "amount": 20}, {"name": "ORS Sachet", "qty": 3, "amount": 45}]})
    return r.json()["id"]


def test_dashboard_pages_load_for_the_right_role():
    c = TestClient(app)
    login(c, "opd")
    page = c.get("/opd")
    assert page.status_code == 200 and "opd.js" in page.text
    login(c, "pharmacy")
    assert "pharmacy.js" in c.get("/pharmacy").text


def test_opd_sees_not_on_prescription():
    c = TestClient(app)
    bid = new_bill(c, "dash-1")
    login(c, "opd")
    d = c.get(f"/api/opd/bills/{bid}").json()
    assert d["not_on_prescription"] == ["ORS Sachet"]  # sample prescription has Paracetamol + Cetirizine


def test_pharmacy_detail_has_activity():
    c = TestClient(app)
    bid = new_bill(c, "dash-2")
    login(c, "pharmacy")
    d = c.get(f"/api/pharmacy/bills/{bid}").json()
    assert d["bill"]["id"] == bid and d["activity"][0]["action"] == "printed"


def test_prescription_photo_is_staff_only():
    c = TestClient(app)
    login(c, "opd")
    r = c.post("/api/opd/prescriptions", data={"roll_no": "23103012", "notes": "test", "items": "[]"},
               files={"photo": ("rx.png", io.BytesIO(b"\x89PNG fake"), "image/png")})
    assert r.status_code == 200
    with get_db() as conn:
        name = conn.execute("SELECT photo_file FROM prescriptions WHERE id = ?", (r.json()["id"],)).fetchone()[0]
    assert c.get(f"/api/opd/uploads/{name}").status_code == 200
    assert TestClient(app).get(f"/api/opd/uploads/{name}").status_code == 401   # not logged in
    assert c.get("/api/opd/uploads/..%2F..%2Fdb.py").status_code == 404           # no path tricks


def test_confirm_page_and_full_flow():
    c = TestClient(app)
    bid = new_bill(c, "dash-3", roll="22104118")
    login(c, "opd")
    c.post(f"/api/opd/bills/{bid}/approve")
    with get_db() as conn:
        token = conn.execute("SELECT token FROM confirm_tokens WHERE bill_id = ?", (bid,)).fetchone()[0]
    student = TestClient(app)
    assert "confirm.js" in student.get(f"/c/{token}").text
    assert student.get(f"/api/confirm/{token}").json()["roll_no"] == "22****18"
    assert student.post(f"/api/confirm/{token}", json={"roll_no": "22104118"}).status_code == 200
    login(c, "pharmacy")
    assert c.post(f"/api/pharmacy/bills/{bid}/handover").json()["status"] == "handed_over"
