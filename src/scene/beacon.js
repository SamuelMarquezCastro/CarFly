import * as THREE from 'three/webgpu'
import { color, mix, mrt, sin, time, uniform, uv } from 'three/tsl'
import { glowMrt } from './bloom.js'

const BEAM_HEIGHT = 400

// Waypoint in de 3D-wereld: een lichtzuil met een pulserende ring op de grond.
// Geel = onderweg, groen = geland.
export function createBeacon() {
  const group = new THREE.Group()
  group.visible = false

  // reached gaat van 0 (onderweg) naar 1 (geland) en kleurt van geel naar groen
  const reached = uniform(0)
  const beaconColor = mix(color(0xffc800), color(0x3ddc84), reached)
  // sin(time) laat het licht zachtjes pulseren
  const pulse = sin(time.mul(3)).mul(0.2).add(0.8)

  // Dichtbij vervaagt de zuil, zodat je het platform ziet bij het landen
  const visibility = uniform(1)

  // Lichtzuil: een open cilinder die naar boven toe vervaagt.
  // uv().y is 0 onderaan en 1 bovenaan de cilinder.
  const beamMaterial = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  })
  // Geen mist, zodat je de zuil ook van ver ziet
  beamMaterial.fog = false
  beamMaterial.colorNode = beaconColor
  beamMaterial.opacityNode = uv().y.oneMinus().pow(1.5).mul(pulse).mul(0.9).mul(visibility)
  beamMaterial.mrtNode = mrt({ bloomIntensity: visibility.mul(0.6) })

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(3, 3, BEAM_HEIGHT, 32, 1, true),
    beamMaterial,
  )
  beam.position.y = BEAM_HEIGHT / 2
  group.add(beam)

  // Ring op de grond die uitdijt, zoals een radarsignaal
  const ringMaterial = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  })
  ringMaterial.fog = false
  ringMaterial.colorNode = beaconColor
  ringMaterial.opacityNode = pulse
  ringMaterial.mrtNode = glowMrt(1)

  const ringGeometry = new THREE.RingGeometry(10.5, 11.5, 64)
  ringGeometry.rotateX(-Math.PI / 2)
  const ring = new THREE.Mesh(ringGeometry, ringMaterial)
  ring.position.y = 0.12
  group.add(ring)

  let elapsed = 0

  return {
    group,
    setReached(isReached) {
      reached.value = isReached ? 1 : 0
    },
    setDistance(distance) {
      visibility.value = THREE.MathUtils.lerp(
        0.06,
        1,
        THREE.MathUtils.smoothstep(distance, 25, 110),
      )
    },
    update(delta) {
      elapsed += delta
      // Elke 1,5 seconde groeit de ring een beetje
      const wave = (elapsed % 1.5) / 1.5
      ring.scale.setScalar(1 + wave * 0.15)
    },
  }
}