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


LAKE_NAMES = {"Lake of the Woods", "Rainy Lake", "Leech Lake", "Mille Lacs Lake", "Lower Red Lake",
              "Upper Red Lake", "Cass Lake", "Lake Winnibigoshish",
              "Vermilion Lake"}  # last one is in ne_10m_lakes_north_america
# Big Stone Lake is in no Natural Earth file: centreline from Ortonville (S) to Browns Valley (N),
# drawn a little over 1 mile wide so it reads at map scale.
# Border lakes (the state line runs down their middle) are drawn unclipped, over the border line.
BORDER_LAKE_NAMES = {"Lake Traverse"}
BIG_STONE_CENTRELINE = [(-96.445, 45.305), (-96.50, 45.32), (-96.57, 45.37), (-96.66, 45.43),
                        (-96.74, 45.49), (-96.80, 45.54), (-96.83, 45.575)]
LAKE_HALF_WIDTH_PX = 2.5
RIVER_NAMES = {"Mississippi", "Red", "Minnesota", "St. Croix", "Cedar", "Des Moines"}
MIN_STEP = 1.5  # px; thins Natural Earth detail the map can't show


def thin_path(coords, closed):
    points = []
    for lon, lat in coords:
        point = project(lon, lat)
        if not points or math.dist(point, points[-1]) >= MIN_STEP:
            points.append(point)
    if len(points) < 2:
        return ""
    return "M" + "L".join(f"{x},{y}" for x, y in points) + ("Z" if closed else "")


def ribbon_path(centreline, half_width):
    """Closed path a fixed width either side of a projected centreline."""
    points = [project(lon, lat) for lon, lat in centreline]
    left, right = [], []
    for i, (x, y) in enumerate(points):
        (ax, ay), (bx, by) = points[max(i - 1, 0)], points[min(i + 1, len(points) - 1)]
        length = math.hypot(bx - ax, by - ay)
        nx, ny = -(by - ay) / length * half_width, (bx - ax) / length * half_width
        left.append((round(x + nx, 1), round(y + ny, 1)))
        right.append((round(x - nx, 1), round(y - ny, 1)))
    ring = left + right[::-1]
    return "M" + "L".join(f"{x},{y}" for x, y in ring) + "Z"


def build_water(lakes_geojson, rivers_geojson, extra_lakes_geojson=None):
    """Lakes as closed paths, rivers as open lines; the app clips both to the state outline."""
    def features(path, names):
        for feature in json.loads(Path(path).read_text(encoding="utf-8"))["features"]:
            geometry = feature["geometry"]
            if geometry and feature["properties"].get("name") in names:
                coords = geometry["coordinates"]
                yield {"LineString": [coords], "MultiLineString": coords, "Polygon": coords,
                       "MultiPolygon": [ring for polygon in coords for ring in polygon]}[geometry["type"]]

    def in_box(ring):
        return any(-97.3 < lon < -89.4 and 43.4 < lat < 49.4 for lon, lat in ring)

    lake_files = [lakes_geojson] + ([extra_lakes_geojson] if extra_lakes_geojson else [])
    lakes = "".join(thin_path(r, True) for path in lake_files
                    for rings in features(path, LAKE_NAMES) for r in rings if in_box(r))
    border_lakes = "".join(thin_path(r, True) for rings in features(lakes_geojson, BORDER_LAKE_NAMES) for r in rings)
    border_lakes += ribbon_path(BIG_STONE_CENTRELINE, LAKE_HALF_WIDTH_PX)
    rivers = "".join(thin_path(r, False) for rings in features(rivers_geojson, RIVER_NAMES) for r in rings if in_box(r))
    return {"lakes": lakes, "borderLakes": border_lakes, "rivers": rivers}


def main(argv):
    # Water mode adds lakes/rivers to the existing map:
    #   build_map.py --water <ne_10m_lakes> <ne_10m_rivers_lake_centerlines> [ne_10m_lakes_north_america]
    # Source: https://github.com/nvkelso/natural-earth-vector (public domain)
    if len(argv) in (4, 5) and argv[1] == "--water":
        map_data = json.loads(OUTPUT_PATH.read_text(encoding="utf-8"))
        map_data.update(build_water(*argv[2:]))
        map_data["source"] = map_data["source"].split(";")[0] + "; water: Natural Earth 1:10m"
        OUTPUT_PATH.write_text(json.dumps(map_data, separators=(",", ":")), encoding="utf-8")
        print(f"lakes {len(map_data['lakes']) // 1024} KB, rivers {len(map_data['rivers']) // 1024} KB")
        return 0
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
