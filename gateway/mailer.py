"""Reset email. Uses SMTP (Mailpit in development). With no SMTP_HOST, reset email is off and
messages are kept in an in-memory OUTBOX for automated tests only (never logged)."""
import smtplib
from email.message import EmailMessage

from arcade import setting
from logs import log_event

OUTBOX = []


def enabled():
    return bool(setting("SMTP_HOST", ""))


def send_reset(to_email, link):
    msg = EmailMessage()
    msg["Subject"] = "AI Arcade password reset"
    msg["From"] = setting("SMTP_FROM", "arcade@localhost")
    msg["To"] = to_email
    msg.set_content(
        "Someone asked to reset your AI Arcade password.\n\n"
        f"Open this link within 30 minutes:\n{link}\n\n"
        "If it was not you, ignore this email."
    )
    if not enabled():
        OUTBOX.append({"to": to_email, "link": link})
        del OUTBOX[:-20]
        return
    try:
        with smtplib.SMTP(setting("SMTP_HOST"), int(setting("SMTP_PORT", "1025")), timeout=10) as smtp:
            user = setting("SMTP_USER", "")
            if user:
                smtp.starttls()
                smtp.login(user, setting("SMTP_PASSWORD", ""))
            smtp.send_message(msg)
    except Exception:
        log_event("gateway", "reset_email_failed", level="WARNING", outcome="error")
