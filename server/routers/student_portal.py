"""
Student login with a one-time code, and the data for the student dashboard.

Flow: student enters roll number -> server emails a 6-digit code (or prints it in
development mode) -> student enters the code -> server sets the ds_student cookie.
"""
import hashlib
import hmac
import logging
import secrets
import time

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel

import mailer
from db import get_db
from services import get_bill
from sessions import STUDENT_COOKIE, STUDENT_SESSION_HOURS, create_session, end_session, require_student

router = APIRouter(prefix="/api/student", tags=["Student portal"])
log = logging.getLogger("uvicorn.error")

CODE_MINUTES = 10
MAX_ATTEMPTS = 5          # wrong guesses allowed per code
RESEND_SECONDS = 60       # wait between codes
MAX_CODES_PER_HOUR = 5
GENERIC = "If this roll number is registered, a code has been sent to the student's institute email."


class RollIn(BaseModel):
    roll_no: str


class VerifyIn(BaseModel):
    roll_no: str
    code: str


def _hash(roll_no: str, code: str) -> str:
    # The code lives 10 minutes and allows 5 guesses, so a keyed SHA-256 is enough here.
    return hashlib.sha256(f"{roll_no}:{code}".encode()).hexdigest()


def _mask(email: str | None) -> str | None:
    if not email or "@" not in email:
        return None
    name, domain = email.split("@", 1)
    return (name[:2] + "•" * max(1, len(name) - 2)) + "@" + domain


@router.post("/otp")
def send_code(body: RollIn):
    roll = body.roll_no.strip()
    now = time.time()
    with get_db() as conn:
        student = conn.execute("SELECT roll_no, email FROM students WHERE roll_no = ?", (roll,)).fetchone()
        recent = conn.execute("SELECT created_at FROM otp_codes WHERE roll_no = ? AND created_at > ? ORDER BY created_at DESC",
                              (roll, now - 3600)).fetchall()
        if recent and now - recent[0]["created_at"] < RESEND_SECONDS:
            raise HTTPException(429, f"Please wait {int(RESEND_SECONDS - (now - recent[0]['created_at']))} seconds before asking for another code.")
        if len(recent) >= MAX_CODES_PER_HOUR:
            raise HTTPException(429, "Too many codes asked for. Try again in an hour.")
        response = {"message": GENERIC, "dev_mode": mailer.dev_mode()}
        if not student:
            # Same answer as for a real student, so roll numbers cannot be probed.
            conn.execute("INSERT INTO otp_codes (roll_no, code_hash, expires_at, attempts, created_at) VALUES (?, '', 0, 0, ?)", (roll, now))
            return response
        if not mailer.dev_mode() and not student["email"]:
            raise HTTPException(400, "No institute email is on record for this roll number. Please contact the dispensary.")
        code = f"{secrets.randbelow(1_000_000):06d}"
        conn.execute("DELETE FROM otp_codes WHERE roll_no = ? AND code_hash != ''", (roll,))  # only the newest code works
        conn.execute("INSERT INTO otp_codes (roll_no, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, 0, ?)",
                     (roll, _hash(roll, code), now + CODE_MINUTES * 60, now))
    try:
        mailer.send_login_code(roll, student["email"], code)
    except Exception as e:
        log.error("could not send login code to %s: %s", roll, e)
        raise HTTPException(503, "Could not send the code right now. Please try again in a minute.")
    response["sent_to"] = _mask(student["email"])
    return response


@router.post("/verify")
def verify_code(body: VerifyIn, response: Response):
    roll, code = body.roll_no.strip(), body.code.strip()
    now = time.time()
    with get_db() as conn:
        row = conn.execute("SELECT * FROM otp_codes WHERE roll_no = ? AND code_hash != '' ORDER BY created_at DESC LIMIT 1",
                           (roll,)).fetchone()
        if not row or row["expires_at"] < now:
            raise HTTPException(400, "This code has expired. Ask for a new one.")
        if row["attempts"] >= MAX_ATTEMPTS:
            raise HTTPException(429, "Too many wrong codes. Ask for a new one.")
        if not hmac.compare_digest(row["code_hash"], _hash(roll, code)):
            conn.execute("UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?", (row["id"],))
            left = MAX_ATTEMPTS - row["attempts"] - 1
            conn.commit()
            raise HTTPException(401, f"Wrong code. {left} tries left." if left else "Wrong code. Ask for a new one.")
        conn.execute("DELETE FROM otp_codes WHERE roll_no = ?", (roll,))
        session_id = create_session(conn, roll, user_type="student", hours=STUDENT_SESSION_HOURS)
    response.set_cookie(STUDENT_COOKIE, session_id, max_age=STUDENT_SESSION_HOURS * 3600,
                        httponly=True, samesite="lax", secure=False)  # set secure=True once on HTTPS
    return {"ok": True}


@router.post("/logout")
def logout(request: Request, response: Response):
    sid = request.cookies.get(STUDENT_COOKIE)
    if sid:
        end_session(sid)
    response.delete_cookie(STUDENT_COOKIE)
    return {"ok": True}


@router.get("/me")
def me(student: dict = Depends(require_student)):
    return student


@router.get("/visits")
def my_visits(student: dict = Depends(require_student)):
    """The student's own bills, newest first. Only ever this student's roll number."""
    with get_db() as conn:
        rows = conn.execute("SELECT id FROM bills WHERE roll_no = ? ORDER BY created_at DESC LIMIT 30",
                            (student["roll_no"],)).fetchall()
        bills = [get_bill(conn, r["id"]) for r in rows]
    for b in bills:  # the student does not need staff-only fields
        b.pop("raw_text", None)
        b.pop("job_id", None)
    return bills
