import * as THREE from 'three/webgpu'
import { color, mix, sin, time, uniform } from 'three/tsl'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { glowMrt } from './bloom.js'

const WHEEL_NAMES = [
  'wheel_front_left',
  'wheel_front_right',
  'wheel_rear_left',
  'wheel_rear_right',
]

export function createCar() {
  const car = new THREE.Group()
  // Eerst draaien (y), dan neus op/neer (x), dan kantelen (z)
  car.rotation.order = 'YXZ'

  // Alles zit in "model", zodat we het model kunnen laten zweven
  // zonder de echte positie van de auto te veranderen
  const model = new THREE.Group()
  car.add(model)

  // Tijdelijke blokjes-auto, zichtbaar tot het echte model geladen is
  const placeholder = new THREE.Mesh(
    new THREE.BoxGeometry(2, 0.8, 4.2),
    new THREE.MeshStandardMaterial({ color: 0xd62828 }),
  )
  placeholder.position.y = 0.6
  model.add(placeholder)

  // TSL-gloed voor hover-ringen en thrusters:
  // thrust gaat van 0 (stil) tot 1 (volle gas) en kleurt van oranje naar blauw,
  // sin(time) laat de gloed snel flikkeren
  const thrust = uniform(0)
  const glow = new THREE.MeshBasicNodeMaterial()
  glow.colorNode = mix(color(0xff7a1a), color(0x4fd8ff), thrust).mul(
    sin(time.mul(20)).mul(0.15).add(0.85),
  )
  // Hover-ringen en thrusters gloeien mee in de bloom
  glow.mrtNode = glowMrt(1.5)

  const wheels = []

  const loader = new GLTFLoader()
  // Ons model is gecomprimeerd met meshopt; deze decoder pakt het uit
  loader.setMeshoptDecoder(MeshoptDecoder)

  loader.load(
    '/models/car.glb',
    (gltf) => {
      const loaded = gltf.scene

      loaded.traverse((part) => {
        // Wielen herkennen aan hun naam uit Blender
        if (WHEEL_NAMES.includes(part.name)) {
          // Eerst rond de eigen as draaien (x), daarna plat klappen (z)
          part.rotation.order = 'ZYX'
          const side = part.name.includes('left') ? 1 : -1
          wheels.push({ part, side, front: part.name.includes('front') })
        }

        // Lichtgevende cyaan delen (hover-ringen, thrusters) krijgen de TSL-gloed
        if (part.isMesh && part.material?.emissive) {
          const e = part.material.emissive
          const isCyan = e.b > 0.5 && e.g > 0.4 && e.r < 0.4
          if (isCyan) part.material = glow
        }
      })

      model.add(loaded)
      placeholder.visible = false
      console.log(`CARFLY-model geladen, ${wheels.length} wielen gevonden`)
    },
    undefined,
    (error) => {
      console.error('Automodel kon niet laden:', error)
    },
  )

  let fold = 0
  let steer = 0
  let squash = 0
  let elapsed = 0

  // Wordt elk frame opgeroepen vanuit create-scene.js
  car.userData.animate = (delta) => {
    elapsed += delta
    const speed = car.userData.speed ?? 0
    // Hoogte boven de grond of het dak onder de auto
    const flying = (car.userData.altitude ?? car.position.y) > 1

    // Wielen vloeiend plat klappen in de lucht, terug uitklappen op de grond
    fold = THREE.MathUtils.damp(fold, flying ? 1 : 0, 4, delta)

    // Voorwielen draaien mee als je stuurt op straat
    steer = THREE.MathUtils.damp(steer, (car.userData.steer ?? 0) * (1 - fold), 9, delta)
    for (const { part, side, front } of wheels) {
      if (front) part.rotation.y = steer * 0.45
      part.rotation.z = fold * (Math.PI / 2) * side
      // Afstand / straal (±0,35 m) = hoeveel het wiel moet draaien
      part.rotation.x -= (speed * delta) / 0.35
    }

    thrust.value = THREE.MathUtils.clamp(Math.abs(speed) / 60, 0, 1)

    // Vering: zakt even door bij het laden van de stuwraketten en bij een landing
    squash = THREE.MathUtils.damp(squash, car.userData.squash ?? 0, 14, delta)
    car.userData.squash = THREE.MathUtils.damp(car.userData.squash ?? 0, 0, 5, delta)
    // Zachtjes op en neer zweven, alleen in de lucht
    const hover = flying ? Math.sin(elapsed * 2) * 0.08 * fold : 0
    model.position.y = hover - squash * 0.12
  }

  return car
}