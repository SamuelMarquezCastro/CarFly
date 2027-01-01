import * as THREE from 'three/webgpu'

export const MAX_SPEED = 60
const ACCELERATION = 25
const TURN_SPEED = 1.5
const CLIMB_SPEED = 20
const MAX_HEIGHT = 400
// Hoe vaak per seconde we de stad onder en voor de auto meten (niet elk frame, dat is te zwaar)
const CHECK_INTERVAL = 1 / 12
// Afstand van het midden van de auto tot de bumper
const CAR_LENGTH = 2.6

// onRestart = R ingedrukt, onCrash = hard tegen een gebouw gebotst
export function createFlightControls(car, { collider, onRestart, onCrash }) {
  const keys = new Set()
  // Besturing op een gsm: waarden van -1 tot 1
  const touch = { throttle: 0, turn: 0, climb: 0 }
  let restartRequested = false
  let speed = 0
  let floor = 0
  let checkTimer = 0
  let crashCooldown = 0

  window.addEventListener('keydown', (event) => {
    // Niet sturen als je op een knop of in een invoerveld staat
    // (anders klikt spatie de knop, of stuur je de auto terwijl je je naam typt)
    if (
      event.target instanceof HTMLButtonElement ||
      event.target instanceof HTMLInputElement
    ) {
      return
    }
    if (event.code === 'KeyR' && !event.repeat) restartRequested = true
    keys.add(event.code)
  })
  window.addEventListener('keyup', (event) => keys.delete(event.code))
  // Ander venster aangeklikt? Dan alle toetsen loslaten
  window.addEventListener('blur', () => keys.clear())

  const isDown = (...codes) => codes.some((code) => keys.has(code))
  const axis = (plus, minus, touchValue) =>
    THREE.MathUtils.clamp(
      (isDown(...plus) ? 1 : 0) - (isDown(...minus) ? 1 : 0) + touchValue,
      -1,
      1,
    )

  function checkCity(delta) {
    checkTimer -= delta
    crashCooldown -= delta
    if (checkTimer > 0) return
    checkTimer = CHECK_INTERVAL

    const { x, y, z } = car.position
    floor = collider.floorAt(x, y, z) ?? floor

    if (Math.abs(speed) < 0.5) return
    const way = Math.sign(speed)
    const dirX = -Math.sin(car.rotation.y) * way
    const dirZ = -Math.cos(car.rotation.y) * way
    // Ver genoeg vooruit kijken voor de afstand tot de volgende meting
    const reach = CAR_LENGTH + Math.abs(speed) * CHECK_INTERVAL * 1.3
    if (!collider.hitsWall(car.position, dirX, dirZ, reach)) return

    const impact = Math.abs(speed)
    // Terugbotsen
    speed = -way * Math.max(3, impact * 0.35)
    if (impact > 10 && crashCooldown <= 0) {
      crashCooldown = 1
      car.userData.shake = 1
      onCrash()
    }
  }

  function stop() {
    speed = 0
    car.userData.speed = 0
    restartRequested = false
  }

  return {
    stop,

    setTouch(values) {
      Object.assign(touch, values)
    },

    // Zet de auto stil op een vaste plek
    place(position, rotationY) {
      stop()
      car.position.copy(position)
      car.rotation.set(0, rotationY, 0)
      floor = position.y
      checkTimer = 0
    },

    // Na de landing: rustig op de grond zakken en recht komen te staan
    settle(delta) {
      stop()
      checkCity(delta)
      car.position.y = THREE.MathUtils.damp(car.position.y, floor, 5, delta)
      car.rotation.x = THREE.MathUtils.damp(car.rotation.x, 0, 5, delta)
      car.rotation.z = THREE.MathUtils.damp(car.rotation.z, 0, 5, delta)
      car.userData.altitude = car.position.y - floor
    },

    // delta = aantal seconden sinds het vorige frame
    update(delta) {
      // Tijdens het spawnen (stad laadt nog) staat de auto stil
      if (car.userData.frozen) {
        stop()
        return
      }
      if (restartRequested) {
        stop()
        onRestart()
        return
      }

      const throttle = axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown'], touch.throttle)
      const turn = axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight'], touch.turn)
      const climb = axis(['Space'], ['ShiftLeft', 'ShiftRight'], touch.climb)

      if (throttle !== 0) {
        speed += throttle * ACCELERATION * delta
      } else {
        speed = THREE.MathUtils.damp(speed, 0, 1.5, delta)
      }
      speed = THREE.MathUtils.clamp(speed, -MAX_SPEED / 3, MAX_SPEED)

      checkCity(delta)

      car.rotation.y += turn * TURN_SPEED * delta
      car.position.y = Math.min(car.position.y + climb * CLIMB_SPEED * delta, MAX_HEIGHT)
      // Niet door de grond of een dak zakken; een helling op gaat vloeiend
      if (car.position.y < floor) {
        // Dalen stopt meteen op de grond, een hobbel of helling nemen we zacht
        car.position.y =
          climb < 0
            ? floor
            : THREE.MathUtils.damp(car.position.y, floor, 12, delta)
      }

      // Vooruit is -z; met sin en cos rijden we in de richting waarin de auto kijkt
      car.position.x -= Math.sin(car.rotation.y) * speed * delta
      car.position.z -= Math.cos(car.rotation.y) * speed * delta

      // Kantelen in bochten en neus omhoog bij stijgen, vloeiend
      car.rotation.z = THREE.MathUtils.damp(car.rotation.z, turn * 0.35, 6, delta)
      car.rotation.x = THREE.MathUtils.damp(car.rotation.x, climb * 0.2, 6, delta)

      // Doorgeven aan de animaties, de opdracht en de HUD
      car.userData.speed = speed
      car.userData.altitude = Math.max(0, car.position.y - floor)
    },
  }
}
