import * as THREE from 'three/webgpu'
import { uv, vec2, smoothstep, uniform } from 'three/tsl'

export function createCarShadow() {
  // uniform = een waarde die we vanuit JavaScript kunnen veranderen terwijl de shader draait
  const strength = uniform(0.5)

  const material = new THREE.MeshBasicNodeMaterial({
    color: 0x000000,
    transparent: true,
    depthWrite: false,
  })

  // TSL: uv() gaat van 0 tot 1 over het vlak, het midden is (0.5, 0.5).
  // Hoe verder van het midden, hoe doorzichtiger -> zachte rand
  const distanceFromCenter = uv().distance(vec2(0.5, 0.5))
  material.opacityNode = smoothstep(0.15, 0.5, distanceFromCenter)
    .oneMinus()
    .mul(strength)

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3), material)
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.02

  return {
    shadow,
    update(car) {
      shadow.position.x = car.position.x
      shadow.position.z = car.position.z
      shadow.rotation.z = car.rotation.y

      // Hoger vliegen = grotere en lichtere schaduw
      const height = car.userData.altitude ?? car.position.y
      shadow.position.y = car.position.y - height + 0.02
      shadow.scale.setScalar(1 + height * 0.02)
      strength.value = 0.5 * THREE.MathUtils.clamp(1 - height / 60, 0.15, 1)
    },
  }
}