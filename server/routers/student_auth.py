"""Temporary student login using roll number (development only)."""

from collections import defaultdict
import time

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

from db import get_db
from sessions import (
    COOKIE_NAME,
    SESSION_HOURS,
    create_student_session,
    current_student,
    end_session,
)

router = APIRouter(prefix="/api/student", tags=["Student login"])

MAX_FAILS = 5
LOCK_SECONDS = 15 * 60
_fails: dict[str, list[float]] = defaultdict(list)


class StudentLogin(BaseModel):
    roll_no: str


def recent_fails(roll_no: str) -> list[float]:
    cutoff = time.time() - LOCK_SECONDS
    _fails[roll_no] = [t for t in _fails[roll_no] if t > cutoff]
    return _fails[roll_no]


@router.post("/login")
def student_login(body: StudentLogin, response: Response):
    roll_no = body.roll_no.strip()

    if not roll_no or len(roll_no) > 30:
        raise HTTPException(400, "Enter a valid roll number")

    if len(recent_fails(roll_no)) >= MAX_FAILS:
        raise HTTPException(429, "Too many attempts. Try again in 15 minutes.")

    with get_db() as conn:
        student = conn.execute(
            "SELECT roll_no FROM students WHERE roll_no = ?",
            (roll_no,),
        ).fetchone()

        if not student:
            _fails[roll_no].append(time.time())
            raise HTTPException(401, "Student record not found")

        _fails.pop(roll_no, None)
        session_id = create_student_session(conn, roll_no)

    response.set_cookie(
        COOKIE_NAME,
        session_id,
        max_age=SESSION_HOURS * 3600,
        httponly=True,
        samesite="lax",
        secure=False,  # Change to True when deployed over HTTPS.
    )

    return {"ok": True}


@router.get("/me")
def student_me(request: Request):
    student = current_student(request)
    if not student:
        raise HTTPException(401, "Not logged in")
    return student


@router.post("/logout")
def student_logout(request: Request, response: Response):
    session_id = request.cookies.get(COOKIE_NAME)
    if session_id:
        end_session(session_id)

    response.delete_cookie(COOKIE_NAME)
    return {"ok": True}