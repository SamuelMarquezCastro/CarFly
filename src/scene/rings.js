import * as THREE from 'three/webgpu'
import { color, float, mix, sin, time, uniform } from 'three/tsl'
import { glowMrt } from './bloom.js'

// Parcours van lichtgevende ringen tussen je startpunt en de bestemming.
// Door een ring vliegen = bonuspunten (zie mission-runner.js). Geel = nog te halen, groen = gehaald.

const RING_RADIUS = 10
const HIT_DISTANCE = 9
const MIN_RINGS = 2
const MAX_RINGS = 6
// Ongeveer om de 200 m een ring
const METERS_PER_RING = 200
// Hoogtes golven op en neer, zodat je moet stijgen en dalen
const BASE_HEIGHT = 55
const HEIGHT_WAVE = 25
// Ruimte tussen een dak en de onderkant van de ring
const ROOF_MARGIN = RING_RADIUS + 8
const MAX_RING_HEIGHT = 380

function createRingMaterial(hit) {
  const material = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  // Geen mist, zodat je de volgende ring ook van ver ziet
  material.fog = false
  const pulse = sin(time.mul(4)).mul(0.15).add(0.85)
  material.colorNode = mix(color(0xffc800), color(0x3ddc84), hit).mul(pulse)
  // Gehaalde ringen worden doorzichtiger
  material.opacityNode = mix(float(1), float(0.35), hit)
  material.mrtNode = glowMrt(1)
  return material
}

export function createRings(collider) {
  const group = new THREE.Group()
  const geometry = new THREE.TorusGeometry(RING_RADIUS, 0.7, 12, 48)
  let rings = []
  let checkTimer = 0
  let checkIndex = 0

  function clear() {
    for (const ring of rings) {
      group.remove(ring.mesh)
      ring.mesh.material.dispose()
    }
    rings = []
  }

  return {
    group,

    // Maakt een nieuw parcours. start en end zijn { lat, lng }.
    // distanceM bepaalt hoeveel ringen er komen. Geeft het aantal terug.
    build(start, end, distanceM) {
      clear()
      const count = THREE.MathUtils.clamp(
        Math.round(distanceM / METERS_PER_RING),
        MIN_RINGS,
        MAX_RINGS,
      )

      for (let i = 0; i < count; i++) {
        // t gaat van net na de start tot net voor de bestemming
        const t = (i + 1) / (count + 1)
        const hit = uniform(0)
        const mesh = new THREE.Mesh(geometry, createRingMaterial(hit))
        group.add(mesh)
        rings.push({
          mesh,
          hit: false,
          hitUniform: hit,
          pop: 0,
          lat: THREE.MathUtils.lerp(start.lat, end.lat, t),
          lng: THREE.MathUtils.lerp(start.lng, end.lng, t),
          baseHeight: BASE_HEIGHT + Math.sin(i * 1.3) * HEIGHT_WAVE,
          height: BASE_HEIGHT + Math.sin(i * 1.3) * HEIGHT_WAVE,
          shownHeight: null,
        })
      }
      return count
    },

    clear,

    // Geeft terug hoeveel ringen je in dit frame nieuw gehaald hebt.
    // geo = omrekening lat/lng -> 3D (opnieuw per frame, zoals de lichtzuil)
    update(delta, car, geo, active) {
      let newHits = 0

      // Staat er een hoog gebouw in de weg? Dan gaat de ring erboven hangen.
      // Eén ring per keer meten, want de stad laadt onderweg nog bij.
      checkTimer -= delta
      if (checkTimer <= 0 && rings.length > 0) {
        checkTimer = 0.25
        const ring = rings[checkIndex++ % rings.length]
        const top = collider.topAt(ring.mesh.position.x, ring.mesh.position.z)
        if (top !== null && !ring.hit) {
          ring.height = Math.min(MAX_RING_HEIGHT, Math.max(ring.baseHeight, top + ROOF_MARGIN))
        }
      }

      rings.forEach((ring, index) => {
        const world = geo.latLngToWorld(ring.lat, ring.lng)
        ring.shownHeight = THREE.MathUtils.damp(
          ring.shownHeight ?? ring.height,
          ring.height,
          3,
          delta,
        )
        ring.mesh.position.set(world.x, ring.shownHeight, world.z)

        // Ring kijkt naar de volgende ring (of naar de vorige voor de laatste)
        const other = rings[index + 1] ?? rings[index - 1]
        if (other) {
          const next = geo.latLngToWorld(other.lat, other.lng)
          const dir = index + 1 < rings.length ? 1 : -1
          ring.mesh.lookAt(
            world.x + (next.x - world.x) * dir,
            ring.shownHeight,
            world.z + (next.z - world.z) * dir,
          )
        }

        if (active && !ring.hit && car.position.distanceTo(ring.mesh.position) < HIT_DISTANCE) {
          ring.hit = true
          ring.hitUniform.value = 1
          ring.pop = 1
          newHits++
        }

        // Korte "pop" als je erdoor vliegt: even groter, dan terug normaal
        ring.pop = THREE.MathUtils.damp(ring.pop, 0, 5, delta)
        ring.mesh.scale.setScalar(1 + ring.pop * 0.4)
      })

      return newHits
    },
  }
}
