const toRad = (deg) => (deg * Math.PI) / 180;

// Metres between two [longitude, latitude] pairs.
function distanceMeters([lng1, lat1], [lng2, lat2]) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

// "Approximate" sharing snaps to the centre of a ~1 km grid cell. It is
// deterministic, so repeated requests can't be averaged back to the truth.
const GRID = 0.01;
const snap = (value) => Number(((Math.floor(value / GRID) + 0.5) * GRID).toFixed(5));
const approximate = ([lng, lat]) => [snap(lng), snap(lat)];

function isValidPosition(longitude, latitude) {
  return (
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    Math.abs(longitude) <= 180 &&
    Math.abs(latitude) <= 90 &&
    !(longitude === 0 && latitude === 0)
  );
}

module.exports = { distanceMeters, approximate, isValidPosition };
