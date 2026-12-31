"""Student login with one-time codes, and the student dashboard API."""
import pytest
from fastapi.testclient import TestClient

import mailer
from app import app
from db import get_db

AGENT = {"X-Agent-Key": "change-me-agent"}
sent = {}


@pytest.fixture(autouse=True)
def capture_codes(monkeypatch):
    sent.clear()
    monkeypatch.setattr(mailer, "send_login_code", lambda roll, email, code: sent.__setitem__(roll, code))
    with get_db() as conn:
        conn.execute("DELETE FROM otp_codes")   # reset rate limits between tests


def login(c, roll):
    assert c.post("/api/student/otp", json={"roll_no": roll}).status_code == 200
    r = c.post("/api/student/verify", json={"roll_no": roll, "code": sent[roll]})
    assert r.status_code == 200
    return r


def test_unknown_roll_gets_the_same_answer():
    c = TestClient(app)
    real = c.post("/api/student/otp", json={"roll_no": "22104118"}).json()["message"]
    fake = c.post("/api/student/otp", json={"roll_no": "99999999"}).json()["message"]
    assert real == fake and "99999999" not in sent


def test_wrong_code_counts_down_then_locks():
    c = TestClient(app)
    c.post("/api/student/otp", json={"roll_no": "23103012"})
    wrong = "000000" if sent["23103012"] != "000000" else "111111"
    for left in (4, 3, 2, 1):
        r = c.post("/api/student/verify", json={"roll_no": "23103012", "code": wrong})
        assert r.status_code == 401 and f"{left} tries left" in r.json()["detail"]
    c.post("/api/student/verify", json={"roll_no": "23103012", "code": wrong})
    r = c.post("/api/student/verify", json={"roll_no": "23103012", "code": sent["23103012"]})
    assert r.status_code == 429  # even the right code is refused now


def test_resend_has_to_wait():
    c = TestClient(app)
    c.post("/api/student/otp", json={"roll_no": "22104118"})
    assert c.post("/api/student/otp", json={"roll_no": "22104118"}).status_code == 429


def test_login_then_dashboard_shows_only_own_bills():
    c = TestClient(app)
    for job, roll in (("stu-1", "22104118"), ("stu-2", "21103045")):
        c.post("/api/bills", headers=AGENT, json={"job_id": job, "roll_no": roll,
               "items": [{"name": "Pantoprazole 40mg", "qty": 10, "amount": 65}]})
    assert c.get("/api/student/visits").status_code == 401
    r = login(c, "22104118")
    assert "ds_student" in r.cookies
    assert c.get("/api/student/me").json()["name"] == "Aman Verma"
    visits = c.get("/api/student/visits").json()
    assert visits and all(v["roll_no"] == "22104118" for v in visits)
    assert "raw_text" not in visits[0]


def test_code_works_only_once():
    c = TestClient(app)
    login(c, "21103045")
    r = TestClient(app).post("/api/student/verify", json={"roll_no": "21103045", "code": sent["21103045"]})
    assert r.status_code == 400


def test_student_and_staff_sessions_do_not_mix():
    c = TestClient(app)
    login(c, "21103045")
    assert c.get("/api/opd/bills").status_code == 401        # student cookie is not a staff login
    staff = TestClient(app)
    staff.post("/api/auth/login", json={"username": "admin", "password": "change-me"})
    assert staff.get("/api/student/me").status_code == 401   # staff cookie is not a student login


def test_pages_redirect_correctly():
    c = TestClient(app)
    r = c.get("/student", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/student/login"
    login(c, "22104118")
    assert c.get("/student", follow_redirects=False).status_code == 200
    assert c.get("/student/login", follow_redirects=False).headers["location"] == "/student"


def test_logout():
    c = TestClient(app)
    login(c, "22104118")
    c.post("/api/student/logout")
    assert c.get("/api/student/me").status_code == 401
