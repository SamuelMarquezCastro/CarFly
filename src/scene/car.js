import * as THREE from 'three/webgpu'
import { color, mix, sin, time, uniform } from 'three/tsl'

export function createCar() {
  const car = new THREE.Group()
  // Eerst draaien (y), dan neus op/neer (x), dan kantelen (z)
  car.rotation.order = 'YXZ'

  // Alles zit in "model", zodat we het model kunnen laten zweven
  // zonder de echte positie van de auto te veranderen
  const model = new THREE.Group()
  car.add(model)

  const paint = new THREE.MeshStandardMaterial({
    color: 0xd62828,
    metalness: 0.6,
    roughness: 0.35,
  })
  const dark = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 })

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.45, 2.6), paint)
  body.position.y = 0.55
  model.add(body)

  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.3, 0.6), paint)
  nose.position.set(0, 0.45, -1.5)
  model.add(nose)

  const cockpit = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.4, 1.2),
    new THREE.MeshStandardMaterial({
      color: 0x7fd3ff,
      metalness: 0.9,
      roughness: 0.05,
      transparent: true,
      opacity: 0.75,
    }),
  )
  cockpit.position.set(0, 0.98, 0.1)
  model.add(cockpit)

  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.3), dark)
  spoiler.position.set(0, 1.0, 1.35)
  model.add(spoiler)

  const wings = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 0.7), dark)
  wings.position.set(0, 0.6, 0.2)
  model.add(wings)

  // Lichten: MeshBasicMaterial reageert niet op licht, dus ze lijken zelf te schijnen
  const headlight = new THREE.MeshBasicMaterial({ color: 0xfff6d5 })
  const taillight = new THREE.MeshBasicMaterial({ color: 0xff2d2d })
  for (const x of [-0.4, 0.4]) {
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.05), headlight)
    front.position.set(x, 0.5, -1.81)
    model.add(front)

    const back = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.05), taillight)
    back.position.set(x, 0.6, 1.31)
    model.add(back)
  }

  // Straalmotoren met een gloed in TSL.
  // thrust gaat van 0 (stil) tot 1 (volle gas) en kleurt van oranje naar blauw.
  // sin(time) laat de gloed snel flikkeren, zoals een echte vlam.
  const thrust = uniform(0)
  const glow = new THREE.MeshBasicNodeMaterial()
  glow.colorNode = mix(color(0xff5a00), color(0x4fd8ff), thrust).mul(
    sin(time.mul(20)).mul(0.15).add(0.85),
  )

  const engineGeometry = new THREE.CylinderGeometry(0.22, 0.28, 0.9, 16)
  engineGeometry.rotateX(Math.PI / 2)
  const glowGeometry = new THREE.CircleGeometry(0.2, 16)

  for (const x of [-1.3, 1.3]) {
    const engine = new THREE.Mesh(engineGeometry, dark)
    engine.position.set(x, 0.55, 0.4)
    model.add(engine)

    const flame = new THREE.Mesh(glowGeometry, glow)
    flame.position.set(x, 0.55, 0.86)
    model.add(flame)
  }

  // Wielen: elk wiel hangt aan een "pivot", een draaipunt.
  // De pivot klapt het wiel plat, het wiel zelf draait rond.
  const wheelGeometry = new THREE.CylinderGeometry(0.3, 0.3, 0.25, 24)
  wheelGeometry.rotateZ(Math.PI / 2)
  const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x111827 })
  const wheels = []

  for (const x of [-0.7, 0.7]) {
    for (const z of [-0.85, 0.85]) {
      const pivot = new THREE.Group()
      pivot.position.set(x, 0.3, z)
      model.add(pivot)

      const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial)
      pivot.add(wheel)
      wheels.push({ pivot, wheel, side: Math.sign(x) })
    }
  }

  let fold = 0
  let elapsed = 0

  // Wordt elk frame opgeroepen vanuit create-scene.js
  car.userData.animate = (delta) => {
    elapsed += delta
    const speed = car.userData.speed ?? 0
    const flying = car.position.y > 1

    // Wielen vloeiend plat klappen in de lucht, terug uitklappen op de grond
    fold = THREE.MathUtils.damp(fold, flying ? 1 : 0, 4, delta)

    for (const { pivot, wheel, side } of wheels) {
      pivot.rotation.z = fold * (Math.PI / 2) * side
      // Afstand / straal = hoeveel het wiel moet draaien
      wheel.rotation.x -= (speed * delta) / 0.3
    }

    thrust.value = THREE.MathUtils.clamp(Math.abs(speed) / 60, 0, 1)

    // Zachtjes op en neer zweven, alleen in de lucht
    model.position.y = flying ? Math.sin(elapsed * 2) * 0.08 * fold : 0
  }

  return car
}