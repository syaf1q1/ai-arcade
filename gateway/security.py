import time
import uuid
from datetime import timedelta

import jwt
from fastapi import HTTPException
from sqlalchemy import select, update

import config
from accounts import digest
from arcade import setting
from db import RefreshSession, User, aware, now

import secrets

SECRET = setting("JWT_SECRET")
if len(SECRET) < 32:
    raise RuntimeError("JWT_SECRET must be at least 32 characters of random data")


def unauthorized(message="Please sign in again.", code="unauthenticated"):
    return HTTPException(401, {"code": code, "message": message})


def make_access_token(user, family=""):
    issued = int(time.time())
    claims = {
        "sub": str(user.id), "iat": issued, "exp": issued + config.ACCESS_MINUTES * 60,
        "jti": uuid.uuid4().hex, "role": user.role or "player", "ver": user.token_version or 0,
        "fam": family, "typ": "access",
    }
    return jwt.encode(claims, SECRET, algorithm=config.JWT_ALGORITHM)


def read_token(token):
    if not token:
        raise unauthorized()
    try:
        claims = jwt.decode(token, SECRET, algorithms=[config.JWT_ALGORITHM],
                            options={"require": ["exp", "iat", "sub", "jti", "ver"]})
    except jwt.ExpiredSignatureError:
        raise unauthorized("Your session expired. Please sign in again.", "token_expired")
    except jwt.InvalidTokenError:
        raise unauthorized()
    if claims.get("typ") != "access":
        raise unauthorized()
    return claims


def make_refresh_token(db, user, family=None):
    raw = secrets.token_urlsafe(32)
    family = family or str(uuid.uuid4())
    db.add(RefreshSession(token_hash=digest(raw), family_id=family, user_id=user.id,
                          expires_at=now() + timedelta(days=config.REFRESH_DAYS)))
    return raw, family


def revoke_family(db, family):
    db.execute(update(RefreshSession).where(RefreshSession.family_id == family, RefreshSession.revoked_at.is_(None))
               .values(revoked_at=now()))


def rotate_refresh_token(db, token):
    """Returns (user, new_raw_token, family). Reuse of an old token revokes the whole family."""
    if not token or len(token) > 128:
        raise unauthorized()
    row = db.get(RefreshSession, digest(token))
    if row is None:
        raise unauthorized()
    if row.revoked_at is not None or aware(row.expires_at) < now():
        raise unauthorized()
    if row.used_at is not None:
        revoke_family(db, row.family_id)
        db.commit()
        raise unauthorized("This session was used twice, so it was closed. Please sign in again.", "session_reused")
    marked = db.execute(update(RefreshSession).where(RefreshSession.token_hash == row.token_hash,
                                                     RefreshSession.used_at.is_(None)).values(used_at=now()))
    if marked.rowcount != 1:
        db.rollback()
        revoke_family(db, row.family_id)
        db.commit()
        raise unauthorized()
    user = db.get(User, row.user_id)
    if user is None:
        raise unauthorized()
    raw, family = make_refresh_token(db, user, row.family_id)
    db.commit()
    return user, raw, family


def revoke_player(db, user_id):
    user = db.get(User, user_id)
    if user is None:
        return
    user.token_version = (user.token_version or 0) + 1
    db.execute(update(RefreshSession).where(RefreshSession.user_id == user_id, RefreshSession.revoked_at.is_(None))
               .values(revoked_at=now()))
    db.commit()


def bearer_or_cookie(request):
    token = request.cookies.get(config.ACCESS_COOKIE)
    if not token:
        auth = request.headers.get("authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth[7:].strip()
    return token


def current_player(request, db):
    claims = read_token(bearer_or_cookie(request))
    try:
        user = db.get(User, int(claims["sub"]))
    except (TypeError, ValueError):
        raise unauthorized()
    if user is None or (user.token_version or 0) != claims.get("ver"):
        raise unauthorized()
    family = claims.get("fam")
    if family:
        revoked = db.scalar(select(RefreshSession.token_hash).where(RefreshSession.family_id == family,
                                                                    RefreshSession.revoked_at.is_not(None)).limit(1))
        if revoked:
            raise unauthorized()
    return user
