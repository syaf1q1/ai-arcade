"""Quiz Showdown rules: the server owns the key, the clock, the rounds and the points."""
import random
import re

ROUNDS = 5
ANSWER_SECONDS = 30
GRACE_SECONDS = 2
POINTS = 10
QUESTION_TRIES = 3
TOPIC_PATTERN = re.compile(r"[A-Za-z0-9][A-Za-z0-9 &'\-]{1,39}")
TOPICS = ["Science & Technology", "Malaysian Geography", "General Knowledge", "Sports Basics", "Computer Science"]
DEFAULT_TOPIC = TOPICS[0]
PLAYERS = ["player", "rookie", "professor", "joker"]
AI_PLAYERS = ["rookie", "professor", "joker"]

# A real model answers easy quiz questions correctly almost every time, so all three rivals scored 50/50 and a player
# could at best tie. Each rival gets a chance to slip on a question it got right, so they play like people:
# Riko about 60 % right, Jax about 65 %, Dr. Vega about 90 %. Only the rivals' picks change; the key, the player's
# score and the scoring rule do not. The practice model already has its own scripted mistakes, so it is left alone.
SLIP_CHANCE = {"rookie": 0.40, "professor": 0.10, "joker": 0.35}
SLIP_REASONS = {
    "en": {"rookie": "Went with my gut… maybe a bit too fast!",
           "professor": "I second-guessed myself on this one.",
           "joker": "Picked the funniest-sounding one. Worth it!"},
    "ms": {"rookie": "Saya ikut gerak hati… mungkin terlalu cepat!",
           "professor": "Saya ragu-ragu dengan jawapan sendiri kali ini.",
           "joker": "Saya pilih yang paling kelakar. Berbaloi!"},
}


class BadMove(ValueError):
    pass


def clean_topic(topic):
    if topic is None or topic == "":
        return DEFAULT_TOPIC
    if not isinstance(topic, str):
        raise BadMove("Pick a topic from the list.")
    topic = " ".join(topic.split())
    if not TOPIC_PATTERN.fullmatch(topic):
        raise BadMove("Topics are 2-40 letters, numbers, spaces, & ' or -.")
    for allowed in TOPICS:
        if allowed.casefold() == topic.casefold():
            return allowed
    raise BadMove("Pick a topic from the list.")


def shuffled(question, rng=random):
    """Mix the four options and move the key with them (models like to put the answer first)."""
    order = list(range(4))
    rng.shuffle(order)
    return question.model_copy(update={
        "options": [question.options[i] for i in order],
        "correct": order.index(question.correct),
    })


def in_time(asked_at, now):
    return 0 <= now - asked_at <= ANSWER_SECONDS + GRACE_SECONDS


def score(scores, correct, choices):
    result = dict(scores)
    for player, choice in choices.items():
        if player in result and type(choice) is int and choice == correct:
            result[player] += POINTS
    return result


def normalize_question(text):
    return " ".join(re.sub(r"[^a-z0-9 ]", " ", text.lower()).split())


def slip(picks, correct, lang="en", rng=random):
    """Return the rivals' picks after their chance to slip. A rival that got it right may switch to one of the three
    wrong options, with an in-character reason; a rival that was already wrong keeps its pick."""
    reasons = SLIP_REASONS.get(lang, SLIP_REASONS["en"])
    out = {}
    for player, pick in picks.items():
        pick = dict(pick)
        if pick.get("choice") == correct and rng.random() < SLIP_CHANCE.get(player, 0):
            pick["choice"] = rng.choice([i for i in range(4) if i != correct])
            pick["reason"] = reasons.get(player, pick.get("reason", ""))
        out[player] = pick
    return out
