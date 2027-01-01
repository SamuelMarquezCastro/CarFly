import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Grote Markt van Mechelen = (0, 0, 0) in onze scène
const ORIGIN = { lat: 51.0259, lon: 4.4776 }

// Hoeveel meter is één graad? Voor breedtegraad is dat overal ongeveer gelijk.
// Voor lengtegraad wordt het kleiner naar de polen toe, daarom de cos().
const METERS_PER_DEGREE_LAT = 110540
const METERS_PER_DEGREE_LON =
  111320 * Math.cos(ORIGIN.lat * THREE.MathUtils.DEG2RAD)

const ROOF_COLORS = [0xb5523b, 0x9c4a36, 0x6b6e73, 0x8a5a44, 0x5f6368]
const WALL_COLORS = [0xe8dcc8, 0xd9c7a7, 0xc9b79c, 0xf0e6d6, 0xbfae95]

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

  // Geen info in OpenStreetMap? Dan een willekeurige hoogte tussen 7 en 13 m
  return 7 + Math.random() * 6
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)]
}

// Elk gebouw krijgt een eigen dakkleur en muurkleur.
// Een vlak dat naar boven wijst (normal.y > 0.5) is een dak, de rest is muur.
function paintBuilding(geometry) {
  const roof = new THREE.Color(pick(ROOF_COLORS))
  const wall = new THREE.Color(pick(WALL_COLORS))
  const normals = geometry.attributes.normal
  const colors = new Float32Array(normals.count * 3)

  for (let i = 0; i < normals.count; i++) {
    const color = normals.getY(i) > 0.5 ? roof : wall
    color.toArray(colors, i * 3)
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}

// Zoekt snel hoe hoog het gebouw op (x, z) is. De stad is verdeeld in vakken van 40 m,
// zodat we maar enkele gebouwen moeten nakijken in plaats van alle 7500.
function createHeightMap() {
  const CELL = 40
  const cells = new Map()
  const key = (cx, cz) => `${cx},${cz}`

  function isInside(points, x, y) {
    let inside = false
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i]
      const b = points[j]
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
        inside = !inside
      }
    }
    return inside
  }

  return {
    add(polygon, height) {
      const [outline, ...holes] = polygon.map(ringToPoints)
      const box = new THREE.Box2().setFromPoints(outline)
      const building = { outline, holes, height }
      for (let cx = Math.floor(box.min.x / CELL); cx <= Math.floor(box.max.x / CELL); cx++) {
        for (let cy = Math.floor(box.min.y / CELL); cy <= Math.floor(box.max.y / CELL); cy++) {
          const id = key(cx, cy)
          if (!cells.has(id)) cells.set(id, [])
          cells.get(id).push(building)
        }
      }
    },
    heightAt(x, z) {
      // y = meter naar het noorden, dus het omgekeerde van z
      const y = -z
      let height = 0
      for (const building of cells.get(key(Math.floor(x / CELL), Math.floor(y / CELL))) ?? []) {
        if (
          building.height > height &&
          isInside(building.outline, x, y) &&
          !building.holes.some((hole) => isInside(hole, x, y))
        ) {
          height = building.height
        }
      }
      return height
    },
  }
}

export function createOsmBuildings(url, container) {
  const heightMap = createHeightMap()
  const group = new THREE.Group()
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
  })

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
          paintBuilding(building)
          geometries.push(building)
          heightMap.add(polygon, height)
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

  // heightAt(x, z) = hoogte van het dak op die plek, of 0 op straat
  return { group, heightAt: heightMap.heightAt }
}