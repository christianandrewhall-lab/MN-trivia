"""Append daily puzzles to content/schedule.json from approved, unused facts.

Existing days are never changed, so shared results stay valid.
Usage: python scripts/build_schedule.py [--allow-drafts --out PATH]
"""
import argparse
import hashlib
import json
import sys
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

from validate_facts import DEFAULT_FACTS_PATH, REPO_ROOT, load_facts, miles_between, validate

LAUNCH_DATE = "2026-12-09"
CLUES_PER_DAY = 5
MAX_PER_CATEGORY = 2
MAX_METRO = 2
METRO_CENTER = {"lat": 44.98, "lon": -93.27}  # downtown Minneapolis
METRO_RADIUS_MILES = 25
MIN_SPACING_MILES = 15
DEFAULT_SCHEDULE_PATH = REPO_ROOT / "content" / "schedule.json"


def is_metro(fact):
    return miles_between(fact, METRO_CENTER) <= METRO_RADIUS_MILES


def fits_day(day_facts, candidate):
    categories = Counter(f["category"] for f in day_facts)
    if categories[candidate["category"]] >= MAX_PER_CATEGORY:
        return False
    if is_metro(candidate) and sum(is_metro(f) for f in day_facts) >= MAX_METRO:
        return False
    return all(miles_between(f, candidate) >= MIN_SPACING_MILES for f in day_facts)


def stable_order(fact):
    # Deterministic shuffle so days mix categories without depending on file order.
    return hashlib.sha256(fact["id"].encode()).hexdigest()


def extend_schedule(schedule, facts, allow_drafts=False):
    """Return (new_schedule, days_added, unused_count). Never edits existing days."""
    usable_statuses = {"approved", "draft"} if allow_drafts else {"approved"}
    used_ids = {fact_id for ids in schedule["days"].values() for fact_id in ids}
    pool = sorted(
        (f for f in facts if f["status"] in usable_statuses and f["id"] not in used_ids),
        key=stable_order,
    )

    days = dict(schedule["days"])
    next_date = (
        date.fromisoformat(max(days)) + timedelta(days=1) if days else date.fromisoformat(schedule["launch"])
    )
    days_added = 0
    while True:
        day_facts = []
        for candidate in pool:
            if fits_day(day_facts, candidate):
                day_facts.append(candidate)
                if len(day_facts) == CLUES_PER_DAY:
                    break
        if len(day_facts) < CLUES_PER_DAY:
            break
        days[next_date.isoformat()] = [f["id"] for f in day_facts]
        pool = [f for f in pool if f not in day_facts]
        next_date += timedelta(days=1)
        days_added += 1
    return {"launch": schedule["launch"], "days": days}, days_added, len(pool)


def main(argv):
    parser = argparse.ArgumentParser()
    parser.add_argument("--facts", default=DEFAULT_FACTS_PATH)
    parser.add_argument("--out", default=DEFAULT_SCHEDULE_PATH)
    parser.add_argument("--allow-drafts", action="store_true", help="local testing only; never commit the output")
    args = parser.parse_args(argv[1:])

    facts = load_facts(args.facts)
    errors, _ = validate(facts)
    if errors:
        print("Fix fact errors first (run validate_facts.py).")
        return 1

    out_path = Path(args.out)
    schedule = (
        json.loads(out_path.read_text(encoding="utf-8")) if out_path.exists() else {"launch": LAUNCH_DATE, "days": {}}
    )
    updated, days_added, unused = extend_schedule(schedule, facts, args.allow_drafts)
    out_path.write_text(json.dumps(updated, indent=2) + "\n", encoding="utf-8")

    last_day = max(updated["days"]) if updated["days"] else "none"
    print(f"Added {days_added} day(s). Scheduled through {last_day}. {unused} usable fact(s) left over.")
    if unused:
        print(f"Need at least {CLUES_PER_DAY - unused % CLUES_PER_DAY} more approved fact(s) to fill another day "
              "(spacing/category rules may need more).")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
