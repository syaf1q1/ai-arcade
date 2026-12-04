import hashlib
import re
import secrets
from datetime import timedelta

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from email_validator import EmailNotValidError, validate_email
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError

import config
from db import RefreshSession, ResetToken, User, aware, new_game_id, now

hasher = PasswordHasher()
DUMMY_HASH = hasher.hash(secrets.token_urlsafe(16))
WRONG_LOGIN = "Email or password is wrong."
FORGOT_REPLY = "If that email has an account, a link is on its way."


class AccountError(Exception):
    def __init__(self, message, status=400, code="bad_request"):
        super().__init__(message)
        self.message = message
        self.status = status
        self.code = code


def clean_email(email):
    if not isinstance(email, str) or len(email) > 254:
        raise AccountError("Type a real email address.", 422, "invalid_email")
    try:
        return validate_email(email.strip(), check_deliverability=False).normalized.lower()
    except EmailNotValidError:
        raise AccountError("Type a real email address.", 422, "invalid_email")


def check_username(username):
    if not isinstance(username, str):
        raise AccountError("Choose a username.", 422, "invalid_username")
    username = username.strip()
    if not re.fullmatch(config.USERNAME_PATTERN, username):
        raise AccountError("Username: 3-20 letters, numbers or underscores.", 422, "invalid_username")
    if username.lower() in config.RESERVED_NAMES:
        raise AccountError("That username is reserved. Pick another.", 422, "invalid_username")
    return username


def check_password(password, email, username):
    if not isinstance(password, str):
        raise AccountError("Choose a password.", 422, "invalid_password")
    if not config.MIN_PASSWORD <= len(password) <= config.MAX_PASSWORD:
        raise AccountError(f"Password must be {config.MIN_PASSWORD}-{config.MAX_PASSWORD} characters.", 422, "invalid_password")
    lowered = password.lower()
    if lowered in config.COMMON_PASSWORDS or len(set(password)) < 4:
        raise AccountError("That password is too common. Try a longer phrase.", 422, "invalid_password")
    if (email and lowered == email.lower()) or (username and lowered == username.lower()):
        raise AccountError("Password must not be your email or username.", 422, "invalid_password")
    return password


def _check_again(password, again):
    if not isinstance(again, str) or not secrets.compare_digest(password.encode(), again.encode()):
        raise AccountError("The two passwords do not match.", 422, "password_mismatch")


def register(db, email, username, password, again):
    email = clean_email(email)
    username = check_username(username)
    check_password(password, email, username)
    _check_again(password, again)
    user = User(email=email, username=username, password_hash=hasher.hash(password), game_id=new_game_id())
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AccountError("That email or username is already taken.", 409, "taken")
    return user


def verify_password(user, password):
    try:
        ok = hasher.verify(user.password_hash, password or "")
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False
    if ok and hasher.check_needs_rehash(user.password_hash):
        user.password_hash = hasher.hash(password)
    return ok


def find_by_email(db, email):
    return db.scalar(select(User).where(func.lower(User.email) == email.lower()))


def login(db, email, password):
    try:
        email = clean_email(email)
    except AccountError:
        email = None
    user = find_by_email(db, email) if email else None
    if user is None:
        try:
            hasher.verify(DUMMY_HASH, password or "x")
        except VerificationError:
            pass
        raise AccountError(WRONG_LOGIN, 401, "wrong_login")
    if not verify_password(user, password):
        raise AccountError(WRONG_LOGIN, 401, "wrong_login")
    db.commit()
    return user


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def request_reset(db, email):
    """Returns (user, raw_token) or (None, None). The caller always answers FORGOT_REPLY."""
    try:
        email = clean_email(email)
    except AccountError:
        return None, None
    user = find_by_email(db, email)
    if user is None:
        digest(secrets.token_urlsafe(32))  # keep work similar
        return None, None
    raw = secrets.token_urlsafe(32)
    db.add(ResetToken(token_hash=digest(raw), user_id=user.id, expires_at=now() + timedelta(minutes=config.RESET_MINUTES)))
    db.commit()
    return user, raw


def revoke_sessions(db, user):
    user.token_version = (user.token_version or 0) + 1
    db.execute(update(RefreshSession).where(RefreshSession.user_id == user.id, RefreshSession.revoked_at.is_(None))
               .values(revoked_at=now()))


def reset_password(db, token, new_password, again=None):
    bad = AccountError("This reset link is invalid or has expired.", 400, "bad_reset_token")
    if not isinstance(token, str) or not 20 <= len(token) <= 128:
        raise bad
    row = db.get(ResetToken, digest(token))
    if row is None or row.used_at is not None or aware(row.expires_at) < now():
        raise bad
    user = db.get(User, row.user_id)
    if user is None:
        raise bad
    check_password(new_password, user.email, user.username)
    if again is not None:
        _check_again(new_password, again)
    # consume atomically: only one request can flip used_at from NULL
    consumed = db.execute(update(ResetToken).where(ResetToken.token_hash == row.token_hash, ResetToken.used_at.is_(None))
                          .values(used_at=now()))
    if consumed.rowcount != 1:
        db.rollback()
        raise bad
    user.password_hash = hasher.hash(new_password)
    revoke_sessions(db, user)
    db.commit()
    return user


def require_password(user, password):
    if not verify_password(user, password):
        raise AccountError("Your current password is wrong.", 403, "wrong_password")


def change_username(db, user, new_username, current_password):
    require_password(user, current_password)
    user.username = check_username(new_username)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AccountError("That username is already taken.", 409, "taken")
    return user


def change_password(db, user, current_password, password, again):
    require_password(user, current_password)
    check_password(password, user.email, user.username)
    _check_again(password, again)
    user.password_hash = hasher.hash(password)
    revoke_sessions(db, user)
    db.commit()
    return user


def delete_account(db, user, current_password):
    require_password(user, current_password)
    from results import Result, invalidate_cache
    db.execute(delete(Result).where(Result.user_id == user.id))
    db.execute(delete(RefreshSession).where(RefreshSession.user_id == user.id))
    db.execute(delete(ResetToken).where(ResetToken.user_id == user.id))
    db.delete(user)
    db.commit()
    invalidate_cache()
