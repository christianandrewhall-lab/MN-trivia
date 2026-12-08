"""Build public/map/mn-map.json (projected SVG paths) from US Census cartographic KML.

Usage: python scripts/build_map.py <county_kml> <state_kml>
Source: https://www2.census.gov/geo/tiger/GENZ2023/kml/ (cb_2023_us_county_20m, cb_2023_us_state_20m)
"""
import json
import math
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
OUTPUT_PATH = REPO_ROOT / "public" / "map" / "mn-map.json"
MINNESOTA_FIPS = "27"
KML_NS = {"k": "http://www.opengis.net/kml/2.2"}

# Must match PROJECTION in src/core/geo.js (tests/core.test.js checks this).
PROJECTION = {"lonMin": -97.4, "latMax": 49.5, "kx": math.cos(math.radians(46)), "scale": 180}
PADDING = 8


def project(lon, lat):
    x = (lon - PROJECTION["lonMin"]) * PROJECTION["kx"] * PROJECTION["scale"]
    y = (PROJECTION["latMax"] - lat) * PROJECTION["scale"]
    return round(x, 1), round(y, 1)


def parse_rings(placemark):
    """Return a list of rings ([(lon, lat), ...]) for every outer and inner boundary."""
    rings = []
    for coords in placemark.iterfind(".//k:coordinates", KML_NS):
        ring = []
        for token in coords.text.split():
            lon, lat = token.split(",")[:2]
            ring.append((float(lon), float(lat)))
        rings.append(ring)
    return rings


def minnesota_placemarks(kml_path, name_field):
    root = ET.parse(kml_path).getroot()
    for placemark in root.iterfind(".//k:Placemark", KML_NS):
        fields = {d.get("name"): d.text for d in placemark.iterfind(".//k:SimpleData", KML_NS)}
        if fields.get("STATEFP") == MINNESOTA_FIPS:
            yield fields.get(name_field), parse_rings(placemark)


def ring_to_path(ring):
    points = []
    for lon, lat in ring:
        point = project(lon, lat)
        if not points or point != points[-1]:  # drop duplicates created by rounding
            points.append(point)
    return "M" + "L".join(f"{x},{y}" for x, y in points) + "Z"


def build(county_kml, state_kml):
    counties = [
        {"name": name, "d": "".join(ring_to_path(r) for r in rings)}
        for name, rings in minnesota_placemarks(county_kml, "NAME")
    ]
    state_rings = [ring for _, rings in minnesota_placemarks(state_kml, "NAME") for ring in rings]
    projected = [project(lon, lat) for ring in state_rings for lon, lat in ring]
    xs, ys = [p[0] for p in projected], [p[1] for p in projected]
    view_box = [
        round(min(xs) - PADDING, 1), round(min(ys) - PADDING, 1),
        round(max(xs) - min(xs) + 2 * PADDING, 1), round(max(ys) - min(ys) + 2 * PADDING, 1),
    ]
    return {
        "source": "US Census Bureau cartographic boundary files, 2023, 1:20,000,000",
        "projection": PROJECTION,
        "viewBox": view_box,
        "state": "".join(ring_to_path(r) for r in state_rings),
        "counties": sorted(counties, key=lambda c: c["name"]),
    }


def main(argv):
    if len(argv) != 3:
        print(__doc__)
        return 1
    map_data = build(argv[1], argv[2])
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(map_data, separators=(",", ":")), encoding="utf-8")
    print(f"{len(map_data['counties'])} counties, viewBox {map_data['viewBox']}, "
          f"{OUTPUT_PATH.stat().st_size // 1024} KB -> {OUTPUT_PATH.relative_to(REPO_ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
