import * as THREE from 'three/webgpu'

export const MAX_SPEED = 60
const ACCELERATION = 25
const TURN_SPEED = 1.5
const CLIMB_SPEED = 20
// Zo lang hou je Space ingedrukt voor de auto loskomt van de grond
const CHARGE_SECONDS = 0.45
// Snelheid omhoog op het moment van opstijgen
const TAKEOFF_BOOST = 19
const ROLL_SECONDS = 1
// Onder deze hoogte kan je geen rol maken
const ROLL_ALTITUDE = 6
const MAX_HEIGHT = 400
// Hoe vaak per seconde we de stad onder en voor de auto meten (niet elk frame, dat is te zwaar)
const CHECK_INTERVAL = 1 / 12
// Afstand van het midden van de auto tot de bumper
const CAR_LENGTH = 2.6

// Op de grond is het een gewone auto, in de lucht vlieg je.
// on... = functies die we oproepen als er iets gebeurt (voor geluid en effecten)
export function createFlightControls(
  car,
  {
    collider,
    onRestart,
    onCrash,
    onTakeoff = () => {},
    onTouchdown = () => {},
    onRoll = () => {},
  },
) {
  const keys = new Set()
  // Besturing op een gsm: waarden van -1 tot 1
  const touch = { throttle: 0, turn: 0, climb: 0 }
  // Toestand voor de effecten, het geluid en de HUD
  const flight = { charge: 0, climb: 0, throttle: 0, speedRatio: 0, altitude: 0, grounded: true }
  let restartRequested = false
  let speed = 0
  let floor = 0
  let checkTimer = 0
  let crashCooldown = 0
  let grounded = true
  let verticalSpeed = 0
  let charge = 0
  let bank = 0
  // Rol om de lengteas: richting en hoe ver we zijn (0 tot 1)
  let roll = null
  let rollRequest = 0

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
    if (event.code === 'KeyQ' && !event.repeat) rollRequest = 1
    if (event.code === 'KeyE' && !event.repeat) rollRequest = -1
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
    verticalSpeed = 0
    charge = 0
    roll = null
    rollRequest = 0
    car.userData.steer = 0
    Object.assign(flight, { charge: 0, climb: 0, throttle: 0, speedRatio: 0 })
  }

  function takeOff() {
    grounded = false
    charge = 0
    verticalSpeed = TAKEOFF_BOOST
    car.userData.shake = 0.7
    onTakeoff()
  }

  return {
    flight,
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
      grounded = true
      bank = 0
      Object.assign(flight, { altitude: 0, grounded })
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
      grounded = car.userData.altitude < 0.1
      Object.assign(flight, { altitude: car.userData.altitude, grounded })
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

      if (grounded) {
        // Op de baan: sturen werkt alleen als je rijdt, zoals bij een echte auto
        const grip = THREE.MathUtils.clamp(speed / 12, -1, 1)
        car.rotation.y += turn * TURN_SPEED * 0.8 * grip * delta

        // Space laadt de stuwraketten op, en dan schiet de auto omhoog
        charge = climb > 0 ? charge + delta / CHARGE_SECONDS : 0
        car.userData.squash = Math.max(car.userData.squash ?? 0, charge * 0.6)
        const drop = car.position.y - floor
        if (charge >= 1 || (drop > 1.5 && Math.abs(speed) > 4)) {
          // Ook als je van de rand van het platform rijdt
          takeOff()
        } else {
          car.position.y = THREE.MathUtils.damp(car.position.y, floor, 14, delta)
        }
      } else {
        car.rotation.y += turn * TURN_SPEED * delta
        verticalSpeed = THREE.MathUtils.damp(verticalSpeed, climb * CLIMB_SPEED, 3.2, delta)
        car.position.y = Math.min(car.position.y + verticalSpeed * delta, MAX_HEIGHT)
        if (car.position.y <= floor) {
          const impact = Math.max(0, -verticalSpeed)
          // Een dak of helling die omhoog komt: zacht volgen in plaats van springen
          car.position.y = THREE.MathUtils.damp(car.position.y, floor, 16, delta)
          if (verticalSpeed <= 0) {
            grounded = true
            verticalSpeed = 0
            car.position.y = floor
            car.userData.squash = Math.min(1.5, impact / 8)
            if (impact > 2) onTouchdown(impact)
          }
        }
      }

      // Vooruit is -z; met sin en cos rijden we in de richting waarin de auto kijkt
      car.position.x -= Math.sin(car.rotation.y) * speed * delta
      car.position.z -= Math.cos(car.rotation.y) * speed * delta

      const altitude = Math.max(0, car.position.y - floor)
      if (rollRequest !== 0 && !roll && altitude > ROLL_ALTITUDE) {
        roll = { direction: rollRequest, progress: 0 }
        onRoll(rollRequest)
      }
      rollRequest = 0
      let rollAngle = 0
      if (roll) {
        roll.progress += delta / ROLL_SECONDS
        // Traag beginnen en eindigen, snel in het midden
        rollAngle =
          roll.direction * Math.PI * 2 * THREE.MathUtils.smootherstep(roll.progress, 0, 1)
        if (roll.progress >= 1) {
          roll = null
          rollAngle = 0
        }
      }

      // Kantelen in bochten, en de neus omhoog bij stijgen en gas geven
      bank = THREE.MathUtils.damp(bank, grounded ? 0 : turn * 0.35, 6, delta)
      car.rotation.z = bank + rollAngle
      const pitch = grounded
        ? charge * 0.03
        : THREE.MathUtils.clamp(verticalSpeed / CLIMB_SPEED, -1, 1) * 0.2 - throttle * 0.05
      car.rotation.x = THREE.MathUtils.damp(car.rotation.x, pitch, 6, delta)

      // Doorgeven aan de animaties, de opdracht en de HUD
      car.userData.speed = speed
      car.userData.altitude = altitude
      car.userData.steer = turn
      Object.assign(flight, {
        charge: Math.min(1, charge),
        climb,
        throttle,
        speedRatio: Math.abs(speed) / MAX_SPEED,
        altitude,
        grounded,
      })
    },
  }
}
