import ipaddress

import _paths  # noqa: F401
from arcade import setting

MIN_PASSWORD = 10
MAX_PASSWORD = 256
USERNAME_PATTERN = r"[A-Za-z0-9_]{3,20}"
RESERVED_NAMES = {
    "admin", "root", "moderator", "administrator", "system", "support", "staff", "arcade",
    "gateway", "null", "undefined", "player", "anonymous", "owner", "official",
}
COMMON_PASSWORDS = {
    "password123", "1234567890", "qwertyuiop", "password1234", "12345678910", "iloveyou123",
    "qwerty12345", "letmein1234", "welcome123", "football123", "abc1234567", "passwordpassword",
    "0987654321", "1q2w3e4r5t", "asdfghjkl1", "monkey12345", "dragon12345", "sunshine123",
    "princess123", "baseball123", "superman123", "trustno1234", "admin12345", "changeme123",
    "1111111111", "0000000000", "aaaaaaaaaa", "qwerty123456", "password12345", "zaq12wsxcde",
}
RESET_MINUTES = 30
SITE_URL = setting("SITE_URL", "http://localhost:3100")

ACCESS_MINUTES = 15
REFRESH_DAYS = 7
JWT_ALGORITHM = "HS256"
LIMITS = {
    "login": (5, 900),
    "register": (10, 3600),  # brief 4.2: 10 sign-ups per hour per IP
    "forgot": (3, 3600),
    "forgot_email": (3, 3600),
    "reset": (10, 3600),
    "action": (30, 60),
    "new_game": (10, 3600),
    "leaderboard": (30, 60),
    "account": (10, 900),
    "refresh": (30, 60),
}
DAILY_MODEL_ACTIONS = 300
DAILY_TOKEN_BUDGET = int(setting("DAILY_TOKEN_BUDGET", "200000"))
SPENDING_LIMIT_USD = float(setting("SPENDING_LIMIT_USD", "5"))
PRICE_INPUT_PER_M = float(setting("PRICE_INPUT_PER_M", "0"))
PRICE_OUTPUT_PER_M = float(setting("PRICE_OUTPUT_PER_M", "0"))

ACCESS_COOKIE = "arcade_access"
REFRESH_COOKIE = "arcade_refresh"
COOKIE_SECURE = setting("COOKIE_SECURE", "0") == "1"
ALLOWED_ORIGINS = {o.strip().rstrip("/") for o in setting("ALLOWED_ORIGINS", SITE_URL).split(",") if o.strip()}
# Addresses or CIDR ranges (e.g. the private Docker network) whose X-Forwarded-For we believe.
TRUSTED_PROXIES = [ipaddress.ip_network(p.strip(), strict=False)
                   for p in setting("TRUSTED_PROXIES", "127.0.0.1,::1").split(",") if p.strip()]


def is_trusted_proxy(host):
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        return False
    return any(ip in net for net in TRUSTED_PROXIES)
