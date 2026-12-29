import * as THREE from 'three/webgpu'

export const MAX_SPEED = 60
const ACCELERATION = 25
const TURN_SPEED = 1.5
const CLIMB_SPEED = 20
const MAX_HEIGHT = 400

export function createFlightControls(car) {
  const keys = new Set()
  let resetRequested = false
  // Startpositie wordt bij het eerste frame onthouden (dan staat de auto al op zijn plek)
  let startPosition = null
  let startRotationY = 0

  window.addEventListener('keydown', (event) => {
    // Niet sturen als je op een knop of in een invoerveld staat
    // (anders klikt spatie de knop, of stuur je de auto terwijl je je naam typt)
    if (
      event.target instanceof HTMLButtonElement ||
      event.target instanceof HTMLInputElement
    ) {
      return
    }
    if (event.code === 'KeyR' && !event.repeat) resetRequested = true
    keys.add(event.code)
  })
  window.addEventListener('keyup', (event) => keys.delete(event.code))
  // Ander venster aangeklikt? Dan alle toetsen loslaten
  window.addEventListener('blur', () => keys.clear())

  const isDown = (...codes) => codes.some((code) => keys.has(code))
  let speed = 0

  // Zet de auto terug op de startplek, stil en recht.
  // Na het spawnen op een startlocatie staat die plek in car.userData.spawnPosition.
  function reset() {
    speed = 0
    car.position.copy(car.userData.spawnPosition ?? startPosition)
    car.rotation.set(0, startRotationY, 0)
  }

  // delta = aantal seconden sinds het vorige frame
  return function update(delta) {
    if (!startPosition) {
      startPosition = car.position.clone()
      startRotationY = car.rotation.y
    }

    // Tijdens het spawnen (stad laadt nog) staat de auto stil
    if (car.userData.frozen) {
      speed = 0
      car.userData.speed = 0
      resetRequested = false
      return
    }

    if (resetRequested) {
      resetRequested = false
      reset()
    }

    if (isDown('KeyW', 'ArrowUp')) {
      speed += ACCELERATION * delta
    } else if (isDown('KeyS', 'ArrowDown')) {
      speed -= ACCELERATION * delta
    } else {
      speed = THREE.MathUtils.damp(speed, 0, 1.5, delta)
    }
    speed = THREE.MathUtils.clamp(speed, -MAX_SPEED / 3, MAX_SPEED)

    let turn = 0
    if (isDown('KeyA', 'ArrowLeft')) turn += 1
    if (isDown('KeyD', 'ArrowRight')) turn -= 1
    car.rotation.y += turn * TURN_SPEED * delta

    let climb = 0
    if (isDown('Space')) climb += 1
    if (isDown('ShiftLeft', 'ShiftRight')) climb -= 1
    car.position.y = THREE.MathUtils.clamp(
      car.position.y + climb * CLIMB_SPEED * delta,
      0,
      MAX_HEIGHT,
    )

    // Vooruit is -z; met sin en cos rijden we in de richting waarin de auto kijkt
    car.position.x -= Math.sin(car.rotation.y) * speed * delta
    car.position.z -= Math.cos(car.rotation.y) * speed * delta

    // Kantelen in bochten en neus omhoog bij stijgen, vloeiend
    car.rotation.z = THREE.MathUtils.damp(car.rotation.z, turn * 0.35, 6, delta)
    car.rotation.x = THREE.MathUtils.damp(car.rotation.x, climb * 0.2, 6, delta)

    // Snelheid doorgeven aan de auto, voor de animaties van wielen en motoren
    car.userData.speed = speed
  }
}
