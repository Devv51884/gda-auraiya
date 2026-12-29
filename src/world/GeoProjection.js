import { WORLD_ORIGIN } from '../config/constants.js';

const METERS_PER_DEG_LAT = 111320;
const COS_ORIGIN_LAT = Math.cos((WORLD_ORIGIN.lat * Math.PI) / 180);
const METERS_PER_DEG_LON = METERS_PER_DEG_LAT * COS_ORIGIN_LAT;

/**
 * Local Tangent Plane (East-North-Up) projection anchored to Auraiya's
 * real WGS84 coordinates. Used for starter sector now and OSM road chunks in Milestone 4.
 *
 * Three.js mapping:
 *   +X = East
 *   +Y = Up
 *   -Z = North (+Z = South)
 */
export function latLonToWorld(lat, lon) {
  const x = (lon - WORLD_ORIGIN.lon) * METERS_PER_DEG_LON;
  const z = -(lat - WORLD_ORIGIN.lat) * METERS_PER_DEG_LAT;
  return { x, z };
}

export function worldToLatLon(x, z) {
  const lon = WORLD_ORIGIN.lon + x / METERS_PER_DEG_LON;
  const lat = WORLD_ORIGIN.lat - z / METERS_PER_DEG_LAT;
  return { lat, lon };
}

export function formatCoordinates(x, z) {
  const { lat, lon } = worldToLatLon(x, z);
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${latDir}  ${Math.abs(lon).toFixed(4)}°${lonDir}`;
}
