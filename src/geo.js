const ORIGIN = { lat: 51.0259, lng: 4.4776 }
const METERS_PER_DEGREE_LAT = 110540
const METERS_PER_DEGREE_LNG =
  111320 * Math.cos((ORIGIN.lat * Math.PI) / 180)

export function worldToLatLng(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) {
    throw new TypeError('3D-coördinaten moeten eindige getallen zijn.')
  }

  return {
    lat: ORIGIN.lat - z / METERS_PER_DEGREE_LAT,
    lng: ORIGIN.lng + x / METERS_PER_DEGREE_LNG,
  }
}

export function latLngToWorld(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new TypeError('Latitude en longitude moeten eindige getallen zijn.')
  }

  return {
    x: (lng - ORIGIN.lng) * METERS_PER_DEGREE_LNG,
    z: -(lat - ORIGIN.lat) * METERS_PER_DEGREE_LAT,
  }
}
