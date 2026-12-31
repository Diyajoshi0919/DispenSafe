"""
Sends the student login code.

Real email: set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and MAIL_FROM in server/.env.
Development mode (no SMTP_HOST): the code is printed in the server window instead.
"""
import logging
import os
import smtplib
from email.message import EmailMessage

log = logging.getLogger("uvicorn.error")


def dev_mode() -> bool:
    return not os.environ.get("SMTP_HOST")


def send_login_code(roll_no: str, email: str | None, code: str) -> None:
    if dev_mode():
        log.warning("DEVELOPMENT MODE: login code for %s is %s (set SMTP_HOST in .env to send real emails)", roll_no, code)
        return
    if not email:
        raise RuntimeError("no email on record")
    msg = EmailMessage()
    msg["Subject"] = f"Your Campus Dispensary login code: {code}"
    msg["From"] = os.environ.get("MAIL_FROM", os.environ.get("SMTP_USER", ""))
    msg["To"] = email
    msg.set_content(
        f"Your one-time code is {code}.\n\n"
        "It works for 10 minutes. If you did not ask for it, you can ignore this email.\n\n"
        "Campus Dispensary, NIT Jalandhar"
    )
    port = int(os.environ.get("SMTP_PORT", "587"))
    with smtplib.SMTP(os.environ["SMTP_HOST"], port, timeout=15) as smtp:
        smtp.starttls()
        if os.environ.get("SMTP_USER"):
            smtp.login(os.environ["SMTP_USER"], os.environ.get("SMTP_PASSWORD", ""))
        smtp.send_message(msg)
