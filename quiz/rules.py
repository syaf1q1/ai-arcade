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
