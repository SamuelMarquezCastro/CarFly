import * as THREE from 'three/webgpu'
import { attribute, color, mix, mx_noise_float, sin, smoothstep, time, uniform, uv, vec3 } from 'three/tsl'
import { glowMrt } from './bloom.js'

// Effecten van de stuwraketten: lichtstralen onder en achter de auto, wolken koud gas
// bij het opstijgen en landen, en strepen in de lucht bij hoge snelheid.

const MAX_PUFFS = 420
const MAX_STREAKS = 36

// Plek van de stuwraketten ten opzichte van de auto (x = rechts, z = achter)
const LIFT_JETS = [
  [-0.75, 0.3, -1.35],
  [0.75, 0.3, -1.35],
  [-0.75, 0.3, 1.35],
  [0.75, 0.3, 1.35],
]
const REAR_JETS = [
  [-0.42, 0.55, 2.15],
  [0.42, 0.55, 2.15],
]

function createJetMaterial(power) {
  const material = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  })
  // uv().y = 1 bij de auto en 0 aan de punt van de straal
  const along = uv().y
  const flicker = sin(time.mul(55)).mul(0.12).add(0.88)
  material.colorNode = mix(color(0x2f8dff), color(0xe9fbff), along.pow(2))
  material.opacityNode = along.pow(1.6).mul(power).mul(flicker)
  material.mrtNode = glowMrt(0.35)
  return material
}

function createJets(car, places, length, radius, backwards) {
  const power = uniform(0)
  const geometry = new THREE.ConeGeometry(radius, length, 20, 1, true)
  // Punt naar beneden, brede kant tegen de auto
  geometry.rotateX(Math.PI)
  geometry.translate(0, -length / 2, 0)
  // Na het omkeren loopt uv.y andersom
  const uvs = geometry.attributes.uv
  for (let i = 0; i < uvs.count; i++) uvs.setY(i, 1 - uvs.getY(i))
  const material = createJetMaterial(power)
  const meshes = places.map(([x, y, z]) => {
    const jet = new THREE.Mesh(geometry, material)
    jet.position.set(x, y, z)
    if (backwards) jet.rotation.x = -Math.PI / 2
    car.add(jet)
    return jet
  })
  return {
    set(value) {
      power.value = Math.min(1, value)
      for (const jet of meshes) {
        jet.visible = value > 0.02
        jet.scale.y = 0.25 + value * 0.9
      }
    },
  }
}

function createPuffs() {
  const geometry = new THREE.PlaneGeometry(1, 1)
  const alphas = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS), 1)
  const seeds = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS), 1)
  alphas.setUsage(THREE.DynamicDrawUsage)
  for (let i = 0; i < MAX_PUFFS; i++) seeds.setX(i, Math.random() * 50)
  geometry.setAttribute('puffAlpha', alphas)
  geometry.setAttribute('puffSeed', seeds)

  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  const centered = uv().sub(0.5)
  const seed = attribute('puffSeed', 'float')
  // Ruis maakt van elk rond vlekje een rafelig wolkje
  const noise = mx_noise_float(vec3(centered.mul(5), seed)).mul(0.5).add(0.5)
  const soft = smoothstep(0.5, 0.05, centered.length())
  material.colorNode = mix(color(0xc9d6e0), color(0xffffff), noise)
  material.opacityNode = soft.mul(noise.mul(0.9).add(0.25)).mul(attribute('puffAlpha', 'float'))

  const mesh = new THREE.InstancedMesh(geometry, material, MAX_PUFFS)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.renderOrder = 2

  const puffs = Array.from({ length: MAX_PUFFS }, () => ({
    life: 0,
    duration: 1,
    size: 1,
    grow: 1,
    alpha: 1,
    spin: 0,
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
  }))
  const matrix = new THREE.Matrix4()
  const scale = new THREE.Vector3()
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0)
  const spin = new THREE.Quaternion()
  const axis = new THREE.Vector3(0, 0, 1)
  let cursor = 0
  for (let i = 0; i < MAX_PUFFS; i++) mesh.setMatrixAt(i, hidden)

  return {
    mesh,
    emit(position, velocity, { duration, size, grow, alpha }) {
      const puff = puffs[cursor++ % MAX_PUFFS]
      puff.life = duration
      puff.duration = duration
      puff.size = size
      puff.grow = grow
      puff.alpha = alpha
      puff.spin = Math.random() * 6
      puff.position.copy(position)
      puff.velocity.copy(velocity)
    },
    // floor = hoogte van de grond: wolkjes rollen daarover weg in plaats van erdoor te zakken
    update(delta, camera, floor) {
      const drag = Math.exp(-2.2 * delta)
      puffs.forEach((puff, index) => {
        if (puff.life <= 0) return
        puff.life -= delta
        if (puff.life <= 0) {
          mesh.setMatrixAt(index, hidden)
          return
        }
        puff.velocity.multiplyScalar(drag)
        puff.velocity.y += 0.5 * delta
        puff.position.addScaledVector(puff.velocity, delta)

        const age = 1 - puff.life / puff.duration
        const size = puff.size + puff.grow * Math.sqrt(age)
        puff.position.y = Math.max(puff.position.y, floor + size * 0.22)
        scale.setScalar(size)
        spin.setFromAxisAngle(axis, puff.spin + age * 0.6).premultiply(camera.quaternion)
        mesh.setMatrixAt(index, matrix.compose(puff.position, spin, scale))
        // Snel opkomen, traag verdwijnen
        alphas.setX(index, puff.alpha * Math.min(1, age * 12) * (1 - age) ** 1.5)
      })
      mesh.instanceMatrix.needsUpdate = true
      alphas.needsUpdate = true
    },
  }
}

function createStreaks() {
  const strength = uniform(0)
  const material = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  material.fog = false
  material.colorNode = color(0xffffff)
  material.opacityNode = strength
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.025, 0.025, 1),
    material,
    MAX_STREAKS,
  )
  mesh.frustumCulled = false
  mesh.visible = false
  const spread = () => {
    const angle = Math.random() * Math.PI * 2
    const radius = 5 + Math.random() * 11
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
  }
  const streaks = Array.from({ length: MAX_STREAKS }, () => ({
    ...spread(),
    z: -60 + Math.random() * 80,
    length: 3 + Math.random() * 5,
  }))
  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const scale = new THREE.Vector3(1, 1, 1)
  const still = new THREE.Quaternion()

  return {
    mesh,
    update(delta, car, speedRatio) {
      const amount = THREE.MathUtils.smoothstep(speedRatio, 0.55, 1)
      mesh.visible = amount > 0.01
      if (!mesh.visible) return
      strength.value = amount * 0.3
      mesh.position.copy(car.position)
      mesh.rotation.y = car.rotation.y
      streaks.forEach((streak, index) => {
        streak.z += (70 + speedRatio * 60) * delta
        if (streak.z > 20) {
          Object.assign(streak, spread())
          streak.z = -60
        }
        position.set(streak.x, streak.y, streak.z)
        scale.z = streak.length * amount
        mesh.setMatrixAt(index, matrix.compose(position, still, scale))
      })
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

export function createThrusterFx(car) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const group = new THREE.Group()
  const puffs = createPuffs()
  const streaks = createStreaks()
  group.add(puffs.mesh, streaks.mesh)
  const lift = createJets(car, LIFT_JETS, 2.6, 0.3, false)
  const rear = createJets(car, REAR_JETS, 3.4, 0.24, true)

  const point = new THREE.Vector3()
  const velocity = new THREE.Vector3()
  let liftPower = 0
  let rearPower = 0
  let pending = 0

  // Ring van gas die over de grond wegrolt
  function groundBurst(amount, force) {
    const floor = car.position.y - (car.userData.altitude ?? 0)
    for (let i = 0; i < amount; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = force * (0.5 + Math.random() * 0.8)
      point.set(
        car.position.x + Math.cos(angle) * 1.2,
        floor + 0.3,
        car.position.z + Math.sin(angle) * 1.8,
      )
      velocity.set(Math.cos(angle) * speed, Math.random() * 1.5, Math.sin(angle) * speed)
      puffs.emit(point, velocity, {
        duration: 1.3 + Math.random() * 1.1,
        size: 0.8,
        grow: 4 + Math.random() * 3,
        alpha: 0.5,
      })
    }
  }

  function puffFrom([x, y, z], dirX, dirY, dirZ, force) {
    point.set(x, y, z)
    car.localToWorld(point)
    velocity.set(dirX, dirY, dirZ).applyQuaternion(car.quaternion).multiplyScalar(force)
    velocity.x += (Math.random() - 0.5) * 2
    velocity.z += (Math.random() - 0.5) * 2
    puffs.emit(point, velocity, {
      duration: 0.5 + Math.random() * 0.5,
      size: 0.35,
      grow: 1.8 + Math.random(),
      alpha: 0.42,
    })
  }

  return {
    group,

    takeoff() {
      groundBurst(90, 15)
      liftPower = 1.3
    },
    touchdown(impact) {
      groundBurst(Math.round(20 + impact * 4), 5 + impact * 0.6)
    },
    roll(direction) {
      // Kleine stuwraketten opzij duwen de auto rond
      for (let i = 0; i < 16; i++) {
        puffFrom([direction * 1, 0.7, -1 + Math.random() * 2], direction, 0.3, 0, 9)
      }
    },

    // flight = { charge, climb, throttle, speedRatio, altitude }
    update(delta, camera, flight) {
      const { charge, climb, throttle, speedRatio, altitude } = flight
      const airborne = altitude > 0.3
      // In de lucht branden ze altijd zacht, want iets moet de auto omhoog houden
      const wantedLift = airborne ? 0.3 + Math.max(0, climb) * 0.7 : charge * 0.8
      const wantedRear = airborne ? Math.max(0, throttle) * 0.45 + speedRatio * 0.55 : 0
      liftPower = THREE.MathUtils.damp(liftPower, wantedLift, 7, delta)
      rearPower = THREE.MathUtils.damp(rearPower, wantedRear, 7, delta)
      lift.set(liftPower)
      rear.set(rearPower)

      // Gas: veel bij het laden en vlak boven de grond, bijna niets hoog in de lucht
      const nearGround = airborne ? Math.max(0, 1 - altitude / 9) : 0
      const rate = charge * 70 + nearGround * 55 + (airborne ? Math.max(0, climb) * 26 : 0)
      pending += rate * delta
      while (pending >= 1) {
        pending -= 1
        const jet = LIFT_JETS[Math.floor(Math.random() * LIFT_JETS.length)]
        puffFrom(jet, 0, -1, 0, 9)
        if (nearGround > 0.2 && Math.random() < 0.5) groundBurst(1, 9)
      }

      puffs.update(delta, camera, car.position.y - altitude)
      if (!calm) streaks.update(delta, car, airborne ? speedRatio : 0)
    },
  }
}
