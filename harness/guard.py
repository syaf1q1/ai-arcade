"""The AI harness helpers shared by every game."""
import re

from pydantic import BaseModel, ValidationError

MAX_INPUT = 200
CONTROL_CHARACTERS = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")
MAX_STEPS = 12
MAX_TOKENS_PER_GAME = 20000
MODEL_TIMEOUT_SECONDS = 30
SAFE_FALLBACKS = {"mystery": "unclear", "kitchen": None, "quiz": None}


class BadInput(ValueError):
    pass


def clean_input(text, limit=MAX_INPUT, minimum=1):
    """Remove control characters, collapse spaces, trim. Too long is rejected (never silently cut)."""
    if not isinstance(text, str):
        raise BadInput("Type some text.")
    text = CONTROL_CHARACTERS.sub(" ", text)
    text = " ".join(text.split())
    if len(text) > limit:
        raise BadInput(f"Keep it under {limit + 1} characters.")
    if len(text) < minimum:
        raise BadInput("That is too short.")
    return text


def validate(reply, shape, game):
    """Check a reply against a Pydantic shape (or plain str). Return the safe fallback instead of raising."""
    try:
        if shape is str:
            if not isinstance(reply, str) or not reply.strip():
                raise ValueError("empty")
            return reply.strip()
        if isinstance(reply, shape):
            return reply
        if isinstance(reply, str):
            return shape.model_validate_json(_strip_fences(reply))
        return shape.model_validate(reply)
    except (ValidationError, ValueError, TypeError):
        return SAFE_FALLBACKS.get(game)


def _strip_fences(text):
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
    start, end = text.find("{"), text.rfind("}")
    return text[start:end + 1] if start != -1 and end > start else text


def within_budget(steps, tokens, max_steps=MAX_STEPS, max_tokens=MAX_TOKENS_PER_GAME):
    return steps < max_steps and tokens < max_tokens


def never_in(prompt, secrets):
    """Test helper: raise if any secret string appears in a prompt."""
    text = prompt if isinstance(prompt, str) else repr(prompt)
    lowered = text.casefold()
    for secret in secrets:
        if secret and str(secret).casefold() in lowered:
            raise AssertionError(f"secret leaked into prompt: {secret!r}")
    return True


__all__ = ["BaseModel", "clean_input", "validate", "within_budget", "never_in", "BadInput"]
