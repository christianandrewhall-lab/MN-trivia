import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

from build_schedule import extend_schedule, is_metro  # noqa: E402
from validate_facts import validate  # noqa: E402

# Spread-out points around Minnesota (none within 15 mi of each other, none metro).
SPREAD_POINTS = [
    (47.24, -95.21), (49.34, -95.06), (47.90, -90.56), (43.63, -92.22), (46.78, -92.09),
    (44.09, -95.05), (45.89, -95.38), (44.01, -96.33), (45.96, -94.39), (44.22, -95.47),
    (45.74, -94.95), (47.24, -93.53), (44.02, -92.47), (43.64, -94.10), (47.47, -94.88),
    (45.10, -94.41), (48.71, -94.60), (46.88, -96.77), (43.67, -92.97), (46.73, -95.70),
    (45.01, -96.20), (44.78, -94.99), (47.46, -92.54), (48.91, -95.31), (44.45, -92.27),
    (46.42, -94.27), (47.02, -91.67), (48.85, -95.76), (43.72, -96.19), (47.90, -91.87),
]
CATEGORIES = ["geography", "history", "people", "culture", "food", "sports", "industry", "nature"]


def make_fact(index, lat, lon, category=None, status="approved", **overrides):
    fact = {
        "id": f"t-{index:04d}", "clue": "A clue", "answer": f"Place {index}", "lat": lat, "lon": lon,
        "category": category or CATEGORIES[index % len(CATEGORIES)], "explanation": "Because.",
        "source": "https://example.org", "status": status,
    }
    fact.update(overrides)
    return fact


def spread_facts(count=30, status="approved"):
    return [make_fact(i, lat, lon, status=status) for i, (lat, lon) in enumerate(SPREAD_POINTS[:count])]


def empty_schedule():
    return {"launch": "2026-12-09", "days": {}}


class ValidateFactsTests(unittest.TestCase):
    def test_valid_facts_have_no_errors(self):
        errors, warnings = validate(spread_facts())
        self.assertEqual(errors, [])
        self.assertEqual(warnings, [])

    def test_missing_source_is_an_error_naming_the_id(self):
        errors, _ = validate([make_fact(1, 45, -94, source="")])
        self.assertTrue(any("t-0001" in e and "source" in e for e in errors), errors)

    def test_coordinates_outside_minnesota_are_an_error(self):
        errors, _ = validate([make_fact(2, 41.0, -94)])
        self.assertTrue(any("outside Minnesota" in e for e in errors), errors)

    def test_duplicate_id_is_an_error(self):
        facts = [make_fact(3, 45, -94), make_fact(3, 46, -95)]
        errors, _ = validate(facts)
        self.assertTrue(any("duplicate" in e for e in errors), errors)

    def test_clue_containing_answer_is_a_warning_case_insensitive(self):
        _, warnings = validate([make_fact(4, 45, -94, answer="Bemidji (Paul Bunyan)", clue="Visit BEMIDJI today")])
        self.assertEqual(len(warnings), 1)


class BuildScheduleTests(unittest.TestCase):
    def test_thirty_approved_facts_make_six_days_without_reuse(self):
        schedule, added, unused = extend_schedule(empty_schedule(), spread_facts())
        self.assertEqual(added, 6)
        self.assertEqual(sorted(schedule["days"])[0], "2026-12-09")
        self.assertEqual(sorted(schedule["days"])[-1], "2026-12-14")
        all_ids = [i for ids in schedule["days"].values() for i in ids]
        self.assertEqual(len(all_ids), 30)
        self.assertEqual(len(set(all_ids)), 30)
        self.assertEqual(unused, 0)

    def test_drafts_and_rejected_are_never_scheduled(self):
        facts = spread_facts(10) + [make_fact(100 + i, lat, lon, status=s)
                                    for i, ((lat, lon), s) in enumerate(zip(SPREAD_POINTS[10:20], ["draft", "rejected"] * 5))]
        schedule, added, _ = extend_schedule(empty_schedule(), facts)
        scheduled = {i for ids in schedule["days"].values() for i in ids}
        self.assertEqual(added, 2)
        self.assertFalse(any(i.startswith("t-01") for i in scheduled))

    def test_allow_drafts_flag_includes_drafts(self):
        _, added, _ = extend_schedule(empty_schedule(), spread_facts(status="draft"), allow_drafts=True)
        self.assertEqual(added, 6)

    def test_no_more_than_two_per_category(self):
        facts = [make_fact(i, lat, lon, category="history") for i, (lat, lon) in enumerate(SPREAD_POINTS[:5])]
        _, added, _ = extend_schedule(empty_schedule(), facts)
        self.assertEqual(added, 0)

    def test_no_more_than_two_metro_answers_per_day(self):
        metro_points = [(44.98, -93.27), (44.95, -93.10), (45.06, -92.81)]  # spaced >=15 mi apart
        facts = [make_fact(i, lat, lon) for i, (lat, lon) in enumerate(metro_points)]
        facts += [make_fact(10 + i, lat, lon) for i, (lat, lon) in enumerate(SPREAD_POINTS[:2])]
        self.assertTrue(all(is_metro(f) for f in facts[:3]))
        _, added, _ = extend_schedule(empty_schedule(), facts)
        self.assertEqual(added, 0)

    def test_close_answers_never_share_a_day(self):
        schedule, _, _ = extend_schedule(empty_schedule(), spread_facts() + [make_fact(200, 47.25, -95.22)])
        for ids in schedule["days"].values():
            self.assertFalse({"t-0000", "t-0200"} <= set(ids))

    def test_rerun_appends_and_keeps_existing_days(self):
        first, _, _ = extend_schedule(empty_schedule(), spread_facts(15))
        second, added, _ = extend_schedule(first, spread_facts(30))
        self.assertEqual(added, 3)
        for day, ids in first["days"].items():
            self.assertEqual(second["days"][day], ids)

    def test_not_enough_facts_adds_nothing_and_reports_leftovers(self):
        schedule, added, unused = extend_schedule(empty_schedule(), spread_facts(4))
        self.assertEqual(added, 0)
        self.assertEqual(unused, 4)
        self.assertEqual(schedule["days"], {})


if __name__ == "__main__":
    unittest.main()
