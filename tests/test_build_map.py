import json
import sys
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "scripts"))

from build_map import project  # noqa: E402

MAP = json.loads((REPO_ROOT / "public" / "map" / "mn-map.json").read_text(encoding="utf-8"))
LABELS = json.loads((REPO_ROOT / "public" / "map" / "labels.json").read_text(encoding="utf-8"))


def inside_view_box(x, y):
    left, top, width, height = MAP["viewBox"]
    return left <= x <= left + width and top <= y <= top + height


class MapOutputTests(unittest.TestCase):
    def test_has_all_87_counties_and_a_state_outline(self):
        self.assertEqual(len(MAP["counties"]), 87)
        self.assertTrue(MAP["state"].startswith("M"))
        self.assertTrue(all(c["d"].startswith("M") for c in MAP["counties"]))

    def test_view_box_contains_extreme_corners(self):
        northwest_angle = project(-95.15, 49.38)
        southeast_corner = project(-91.22, 43.50)
        southwest_corner = project(-96.45, 43.50)
        for point in (northwest_angle, southeast_corner, southwest_corner):
            self.assertTrue(inside_view_box(*point), point)

    def test_labels_lie_within_minnesota_box(self):
        for label in LABELS["cities"] + LABELS["landmarks"]:
            self.assertTrue(43.49 <= label["lat"] <= 49.39 and -97.24 <= label["lon"] <= -89.48, label["name"])

    def test_map_file_is_small(self):
        self.assertLess((REPO_ROOT / "public" / "map" / "mn-map.json").stat().st_size, 150_000)


if __name__ == "__main__":
    unittest.main()
