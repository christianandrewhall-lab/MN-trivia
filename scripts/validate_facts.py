"""Check the fact bank before scheduling. Usage: python scripts/validate_facts.py [facts.json]"""
import json
import math
import re
import sys
from collections import Counter
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_FACTS_PATH = REPO_ROOT / "content" / "facts" / "facts.json"

REQUIRED_FIELDS = ["id", "clue", "answer", "lat", "lon", "category", "explanation", "source", "status"]
CATEGORIES = {"geography", "history", "sports", "culture", "nature", "food", "industry", "people"}
STATUSES = {"draft", "approved", "rejected"}
# Minnesota bounding box with a small margin (Northwest Angle to the SE corner).
LAT_RANGE = (43.49, 49.39)
LON_RANGE = (-97.24, -89.48)
EARTH_RADIUS_MILES = 3958.8


def miles_between(a, b):
    lat1, lat2 = math.radians(a["lat"]), math.radians(b["lat"])
    d_lat, d_lon = lat2 - lat1, math.radians(b["lon"] - a["lon"])
    h = math.sin(d_lat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(d_lon / 2) ** 2
    return 2 * EARTH_RADIUS_MILES * math.asin(math.sqrt(h))


def load_facts(path=DEFAULT_FACTS_PATH):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def validate(facts):
    """Return (errors, warnings). Errors block scheduling; warnings need a human look."""
    errors, warnings = [], []
    for fact_id, count in Counter(f.get("id") for f in facts).items():
        if count > 1:
            errors.append(f"{fact_id}: duplicate id")

    for fact in facts:
        fact_id = fact.get("id", "<no id>")
        missing = [field for field in REQUIRED_FIELDS if fact.get(field) in (None, "")]
        if missing:
            errors.append(f"{fact_id}: missing {', '.join(missing)}")
            continue
        if fact["category"] not in CATEGORIES:
            errors.append(f"{fact_id}: unknown category '{fact['category']}'")
        if fact["status"] not in STATUSES:
            errors.append(f"{fact_id}: unknown status '{fact['status']}'")
        if not (LAT_RANGE[0] <= fact["lat"] <= LAT_RANGE[1] and LON_RANGE[0] <= fact["lon"] <= LON_RANGE[1]):
            errors.append(f"{fact_id}: coordinates outside Minnesota")
        if not str(fact["source"]).startswith("http"):
            errors.append(f"{fact_id}: source is not a URL")
        answer_word = re.split(r"[ (]", fact["answer"])[0].lower()
        if len(answer_word) > 2 and answer_word in fact["clue"].lower():
            warnings.append(f"{fact_id}: clue contains '{answer_word}' from the answer")
    return errors, warnings


def main(argv):
    path = argv[1] if len(argv) > 1 else DEFAULT_FACTS_PATH
    facts = load_facts(path)
    errors, warnings = validate(facts)
    statuses = Counter(f.get("status") for f in facts)
    print(f"{len(facts)} facts: {dict(statuses)}")
    for warning in warnings:
        print(f"WARN  {warning}")
    for error in errors:
        print(f"ERROR {error}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
