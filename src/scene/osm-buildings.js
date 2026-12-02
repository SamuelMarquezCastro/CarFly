import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Grote Markt van Mechelen = (0, 0, 0) in onze scène
const ORIGIN = { lat: 51.0259, lon: 4.4776 }

// Hoeveel meter is één graad? Voor breedtegraad is dat overal ongeveer gelijk.
// Voor lengtegraad wordt het kleiner naar de polen toe, daarom de cos().
const METERS_PER_DEGREE_LAT = 110540
const METERS_PER_DEGREE_LON =
  111320 * Math.cos(ORIGIN.lat * THREE.MathUtils.DEG2RAD)

function toLocal([lon, lat]) {
  // x = meter naar het oosten, y = meter naar het noorden
  return new THREE.Vector2(
    (lon - ORIGIN.lon) * METERS_PER_DEGREE_LON,
    (lat - ORIGIN.lat) * METERS_PER_DEGREE_LAT,
  )
}

function ringToPoints(ring) {
  // In GeoJSON is het laatste punt gelijk aan het eerste; dat hebben we niet nodig
  return ring.slice(0, -1).map(toLocal)
}

function polygonToShape(polygon) {
  const [outer, ...holes] = polygon
  const shape = new THREE.Shape(ringToPoints(outer))
  for (const hole of holes) {
    shape.holes.push(new THREE.Path(ringToPoints(hole)))
  }
  return shape
}

function getHeight(tags) {
  const height = parseFloat(tags.height)
  if (!Number.isNaN(height)) return height

  const levels = parseFloat(tags['building:levels'])
  if (!Number.isNaN(levels)) return levels * 3.2

  // Geen info in OpenStreetMap? Dan een gewoon huis van ongeveer 3 verdiepingen
  return 9
}

export function createOsmBuildings(url, container) {
  const group = new THREE.Group()
  const material = new THREE.MeshStandardMaterial({ color: 0xe8dcc8 })

  // De licentie van OpenStreetMap vraagt een bronvermelding in beeld
  const attribution = document.createElement('div')
  attribution.className = 'map-attribution'
  attribution.textContent = '© OpenStreetMap contributors'
  container.append(attribution)

  fetch(url)
    .then((response) => {
      if (!response.ok) {
        throw new Error(`Bestand niet gevonden (${response.status})`)
      }
      return response.json()
    })
    .then((data) => {
      const geometries = []

      for (const feature of data.features) {
        const geometry = feature.geometry
        if (!geometry) continue

        let polygons = []
        if (geometry.type === 'Polygon') polygons = [geometry.coordinates]
        if (geometry.type === 'MultiPolygon') polygons = geometry.coordinates

        const tags = feature.properties?.tags ?? feature.properties ?? {}
        const height = getHeight(tags)

        for (const polygon of polygons) {
          const building = new THREE.ExtrudeGeometry(polygonToShape(polygon), {
            depth: height,
            bevelEnabled: false,
          })
          // De vorm ligt plat op x/y en wordt in de z-richting omhoog getrokken.
          // Deze draaiing zet hem rechtop: omhoog wordt y, noorden wordt -z.
          building.rotateX(-Math.PI / 2)
          geometries.push(building)
        }
      }

      // Duizenden gebouwen samenvoegen tot één mesh: veel sneller om te tekenen
      const merged = mergeGeometries(geometries)
      for (const building of geometries) building.dispose()

      if (!merged) throw new Error('Gebouwen konden niet samengevoegd worden')
      group.add(new THREE.Mesh(merged, material))
      console.log(`${geometries.length} gebouwen geladen`)
    })
    .catch((error) => {
      console.error('OpenStreetMap-gebouwen konden niet laden:', error)
    })

  return group
}