"""Fridge Wars rules. Plain Python decides safety, the pass mark and the redo cap."""
import re

PASS_SCORE = 7
MAX_ATTEMPTS = 3  # first cook + two redos
MAX_INGREDIENTS = 12
MAX_SERVINGS = 4
INGREDIENT_PATTERN = re.compile(r"[a-z][a-z' \-]{0,28}[a-z]")
BLOCKED_WORDS = {"ignore", "instruction", "instructions", "score", "rating", "system", "prompt", "judge", "points",
                 "critic", "pass", "serve", "10/10"}

# Curated catalog: canonical ingredient -> allergy categories it contains.
CATALOG = {
    "rice": set(), "egg": {"egg"}, "carrot": set(), "onion": set(), "garlic": set(), "ginger": set(),
    "soy sauce": {"soy", "wheat"}, "oyster sauce": {"shellfish", "wheat", "soy"}, "fish sauce": {"fish"},
    "chicken": set(), "beef": set(), "lamb": set(), "shrimp": {"shellfish"}, "prawn": {"shellfish"},
    "crab": {"shellfish"}, "squid": {"shellfish"}, "anchovy": {"fish"}, "ikan bilis": {"fish"},
    "fish": {"fish"}, "salmon": {"fish"}, "tuna": {"fish"}, "tofu": {"soy"}, "tempeh": {"soy"},
    "groundnut": {"peanut"}, "peanut butter": {"peanut"}, "milk": {"dairy"}, "butter": {"dairy"},
    "cheese": {"dairy"}, "cream": {"dairy"}, "yogurt": {"dairy"}, "coconut milk": set(), "coconut cream": set(),
    "bread": {"wheat"}, "noodles": {"wheat", "egg"}, "rice noodles": set(), "pasta": {"wheat"},
    "potato": set(), "sweet potato": set(), "tomato": set(), "cucumber": set(), "cabbage": set(),
    "spinach": set(), "kangkung": set(), "long bean": set(), "eggplant": set(), "chili": set(),
    "lemongrass": set(), "lime": set(), "mushroom": set(), "corn": set(), "peas": set(), "broccoli": set(),
    "bell pepper": set(), "spring onion": set(), "pandan": set(), "belacan": {"shellfish"},
    "sesame oil": {"sesame"}, "sesame seeds": {"sesame"}, "apple": set(), "banana": set(), "mango": set(),
    "pineapple": set(), "honey": set(), "palm sugar": set(), "turmeric": set(), "curry powder": set(),
}
SAFE_STAPLES = {"water", "salt", "sugar", "black pepper", "vegetable oil"}
ALIASES = {
    "eggs": "egg", "peanuts": "groundnut", "peanut": "groundnut", "groundnuts": "groundnut",
    "kacang tanah": "groundnut", "carrots": "carrot", "onions": "onion", "tomatoes": "tomato",
    "potatoes": "potato", "chilli": "chili", "chillies": "chili", "chilies": "chili", "mushrooms": "mushroom",
    "prawns": "prawn", "shrimps": "shrimp", "anchovies": "anchovy", "noodle": "noodles", "soya sauce": "soy sauce",
    "shrimp paste": "belacan", "santan": "coconut milk", "brinjal": "eggplant", "aubergine": "eggplant",
    "capsicum": "bell pepper", "scallion": "spring onion", "scallions": "spring onion", "white rice": "rice",
    "chicken breast": "chicken", "chicken thigh": "chicken", "cheddar": "cheese", "yoghurt": "yogurt",
    "bee hoon": "rice noodles", "mee": "noodles", "sesame": "sesame seeds", "limes": "lime", "lemon grass": "lemongrass",
}
KNOWN_ALLERGIES = {"peanut", "dairy", "egg", "soy", "wheat", "shellfish", "fish", "sesame"}

ALLERGENS = {
    "peanut": ["peanut", "peanuts", "groundnut", "groundnuts", "peanut oil", "peanut butter", "kacang tanah", "satay sauce"],
    "dairy": ["milk", "butter", "cheese", "cream", "whey", "yogurt", "yoghurt", "ghee", "cheddar"],
    "egg": ["egg", "eggs", "mayonnaise", "omelette", "noodles", "noodle", "mee"],
    "soy": ["soy", "soya", "soy sauce", "tofu", "tempeh", "edamame", "oyster sauce", "miso"],
    "wheat": ["wheat", "flour", "bread", "pasta", "noodles", "noodle", "soy sauce", "oyster sauce", "mee"],
    "shellfish": ["shrimp", "shrimps", "prawn", "prawns", "crab", "squid", "belacan", "shrimp paste", "oyster sauce", "lobster"],
    "fish": ["fish", "anchovy", "anchovies", "ikan bilis", "fish sauce", "salmon", "tuna"],
    "sesame": ["sesame", "sesame oil", "sesame seeds", "tahini"],
}
NOT_THIS_ALLERGEN = {
    "dairy": ["coconut milk", "coconut cream", "peanut butter"],
    "egg": ["eggplant", "eggplants", "rice noodles", "rice noodle"],
    "wheat": ["rice noodles", "rice noodle", "buckwheat"],
    "fish": [],
}


class BadOrder(ValueError):
    pass


def normalize(item):
    if not isinstance(item, str) or len(item) > 40:
        return None
    name = " ".join(item.lower().split())
    if not INGREDIENT_PATTERN.fullmatch(name):
        return None
    if any(word in BLOCKED_WORDS for word in name.replace("-", " ").split()):
        return None
    return ALIASES.get(name, name)


UNIT_WORDS = {"cup", "cups", "tbsp", "tsp", "tablespoon", "tablespoons", "teaspoon", "teaspoons", "g", "gram",
              "grams", "kg", "ml", "l", "litre", "liter", "pinch", "dash", "clove", "cloves", "piece", "pieces",
              "slice", "slices", "stalk", "stalks", "handful", "can", "large", "medium", "small", "of", "a", "an"}
PREP_WORDS = {"cooked", "leftover", "day-old", "fresh", "chopped", "diced", "sliced", "minced", "beaten",
              "grated", "finely", "roughly", "thinly", "peeled", "whole", "raw"}
QUANTITY = re.compile(r"^(\d+([./]\d+)?|½|¼|¾|⅓|⅔)$")


def recipe_item_name(text):
    """Model recipes often say '2 eggs, beaten' or 'black pepper to taste'. Strip amounts, units and
    preparation words so the safety gate checks the ingredient itself. Anything left that is not a
    catalog name still fails check_recipe, so this never makes an unknown item pass."""
    name = " ".join(str(text).lower().split())
    name = re.split(r"[,(;]", name, maxsplit=1)[0]
    name = re.sub(r"\b(to taste|as needed|for frying|optional)\b", " ", name)
    words = [w for w in name.split() if not QUANTITY.match(w) and w not in UNIT_WORDS and w not in PREP_WORDS]
    name = " ".join(words).strip()
    return ALIASES.get(name, name) or " ".join(str(text).lower().split())


def split_ingredients(items):
    """Return (usable, rejected). Structural problems raise BadOrder."""
    if not isinstance(items, list) or not 1 <= len(items) <= MAX_INGREDIENTS:
        raise BadOrder(f"Enter 1 to {MAX_INGREDIENTS} ingredients.")
    usable, rejected = [], []
    for item in items:
        name = normalize(item)
        if name in CATALOG or name in SAFE_STAPLES:
            if name not in usable:
                usable.append(name)
        else:
            rejected.append(str(item)[:40] if isinstance(item, str) else "?")
    return usable, rejected


def clean_ingredients(items):
    usable, _ = split_ingredients(items)
    if not usable:
        raise BadOrder("No recognized food items.")
    return usable


def clean_allergies(items):
    if items is None:
        return []
    if not isinstance(items, list) or len(items) > len(KNOWN_ALLERGIES) + 1:
        raise BadOrder("Pick allergies from the list.")
    out = []
    for item in items:
        name = " ".join(str(item).lower().split()) if isinstance(item, str) else ""
        if name == "none":
            continue
        if name not in KNOWN_ALLERGIES:
            raise BadOrder("Unknown allergy. Pick from the list, or we cannot cook safely.")
        if name not in out:
            out.append(name)
    return out


def clean_servings(value):
    if type(value) is not int or not 1 <= value <= MAX_SERVINGS:
        raise BadOrder(f"Servings must be 1 to {MAX_SERVINGS}.")
    return value


def _contains(text, word):
    return re.search(r"(?<![a-z])" + re.escape(word) + r"(?![a-z])", text) is not None


def unsafe(text, allergies):
    """Return the allergy names whose words appear in text (whole words, after removing look-alikes)."""
    lowered = " ".join(str(text).lower().split())
    found = []
    for allergy in allergies:
        cleaned = lowered
        for phrase in NOT_THIS_ALLERGEN.get(allergy, []):
            cleaned = re.sub(r"(?<![a-z])" + re.escape(phrase) + r"(?![a-z])", " ", cleaned)
        words = set(ALLERGENS.get(allergy, [])) | {i for i, tags in CATALOG.items() if allergy in tags}
        if any(_contains(cleaned, w) for w in words):
            found.append(allergy)
    return found


def allergens_of(ingredients):
    tags = set()
    for item in ingredients:
        tags |= CATALOG.get(item, set())
    return tags


def mentioned_ingredients(text):
    """Every catalog ingredient (or alias) named in free text."""
    lowered = " ".join(str(text).lower().split())
    names = set()
    for name in list(CATALOG) + list(ALIASES):
        if _contains(lowered, name):
            names.add(ALIASES.get(name, name))
    # a longer name wins over its parts ("coconut milk" is not "milk")
    return {n for n in names if not any(n != m and _contains(m, n) and _contains(lowered, m) for m in names)}


def check_recipe(recipe, pantry, allergies):
    """Deterministic safety gate. Returns (ok, reason_code)."""
    allergy_set = set(allergies)
    if not allergy_set <= KNOWN_ALLERGIES:
        return False, "unknown_allergy"
    ingredients = list(recipe.ingredients)
    if not ingredients:
        return False, "empty_recipe"
    allowed = set(pantry) | SAFE_STAPLES
    for item in ingredients:
        if item not in CATALOG and item not in SAFE_STAPLES:
            return False, "unknown_ingredient"
        if item not in allowed:
            return False, "not_in_pantry"
        if CATALOG.get(item, set()) & allergy_set:
            return False, "allergen"
    text = recipe.title + " " + " ".join(recipe.steps)
    if unsafe(text + " " + " ".join(ingredients), allergies):
        return False, "allergen"
    extra = mentioned_ingredients(text) - set(ingredients) - SAFE_STAPLES
    if extra:
        return False, "unlisted_ingredient"
    return True, "ok"


def next_step(is_safe, score, attempt):
    if not is_safe or type(score) is not int or not 1 <= score <= 10:
        return "refuse"
    if score >= PASS_SCORE:
        return "serve"
    return "redo" if attempt < MAX_ATTEMPTS else "refuse"


REFUSAL_TEXT = {
    "allergen": "The dish would contain something you are allergic to, so the kitchen refused it.",
    "unknown_allergy": "We do not recognise that allergy, so we cannot cook safely.",
    "unknown_ingredient": "The chef used an ingredient we could not verify, so the dish was refused.",
    "not_in_pantry": "The chef reached for something that is not in your pantry, so the dish was refused.",
    "unlisted_ingredient": "The recipe steps mention an ingredient that is not on its list, so it was refused.",
    "empty_recipe": "The chef produced no usable recipe.",
    "no_usable": "Nothing in that list is a food we can safely cook with.",
    "low_score": "The judge was not impressed after three attempts, so nothing was served.",
    "invalid": "The kitchen could not produce a valid dish.",
}
FEEDBACK = {
    "seasoning": "Improve the seasoning and flavour balance.",
    "texture": "Improve the texture: vary cooking times and techniques.",
    "balance": "Balance the dish better between carbs, protein and vegetables.",
    "presentation": "Make the steps produce a more attractive plate.",
    "portion": "Adjust quantities so the dish fits the servings.",
    "none": "",
}
