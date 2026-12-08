// Equirectangular projection centred on Minnesota. scripts/build_map.py uses the
// same constants and writes them into public/map/mn-map.json; a test checks they match.
export const PROJECTION = Object.freeze({
  lonMin: -97.4,
  latMax: 49.5,
  kx: Math.cos((46 * Math.PI) / 180),
  scale: 180,
});

const EARTH_RADIUS_MILES = 3958.8;
const toRadians = (degrees) => (degrees * Math.PI) / 180;

export function project({ lat, lon }, projection = PROJECTION) {
  return {
    x: (lon - projection.lonMin) * projection.kx * projection.scale,
    y: (projection.latMax - lat) * projection.scale,
  };
}

export function unproject({ x, y }, projection = PROJECTION) {
  return {
    lat: projection.latMax - y / projection.scale,
    lon: projection.lonMin + x / (projection.kx * projection.scale),
  };
}

// Great-circle distance; scoring must use real miles, not screen pixels.
export function milesBetween(a, b) {
  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(h));
}
