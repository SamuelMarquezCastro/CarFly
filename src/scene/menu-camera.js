import * as THREE from 'three/webgpu'

// Camera voor het startscherm: filmische shots van de auto, zoals in een racegame.
// Elke rij van het menu heeft zijn eigen shot. Bij het opstijgen zwaait de camera
// in één beweging naar achter de auto en gaat het licht aan.

// angle: 0 = recht achter de auto, PI = recht ervoor (in radialen)
// radius en height in meter, lookY = hoogte van het punt waar we naar kijken
// shiftX / shiftY: hoeveel de auto opschuift in beeld (deel van de schermbreedte/-hoogte)
const SHOTS = {
  title: { angle: 2.45, radius: 7.2, height: 0.9, lookY: 0.7, fov: 34, shiftX: 0, shiftY: 0.17 },
  location: { angle: 0.75, radius: 13, height: 5.5, lookY: 1.5, fov: 48, shiftX: 0.2, shiftY: 0.05 },
  mission: { angle: 0.6, radius: 9.2, height: 2, lookY: 0.6, fov: 36, shiftX: 0.21, shiftY: 0.05 },
  pilot: { angle: 1.85, radius: 9.6, height: 1.4, lookY: 0.7, fov: 36, shiftX: 0.23, shiftY: 0.05 },
  result: { angle: 2.3, radius: 9.5, height: 1.8, lookY: 0.9, fov: 40, shiftX: 0.21, shiftY: 0.05 },
  launch: { angle: 2.55, radius: 7.8, height: 0.7, lookY: 0.7, fov: 36, shiftX: 0.21, shiftY: 0.05 },
}
// Volgcamera (ook gebruikt in create-scene.js): laag achter de auto op straat, hoger in de lucht
export const FOLLOW_GROUND = { radius: 8.5, height: 2.7, lookY: 1.1 }
export const FOLLOW_AIR = { radius: 12, height: 5, lookY: 1 }
const FOLLOW = { angle: 0, ...FOLLOW_GROUND, fov: 60, shiftX: 0, shiftY: 0 }

// Donkerder beeld in het menu, normaal licht tijdens de vlucht
const MENU_EXPOSURE = 0.6
const FLIGHT_EXPOSURE = 1
const LAUNCH_SECONDS = 2.4

export function createMenuCamera({ camera, car, renderer, collider }) {
  const calmMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const now = { ...SHOTS.title }
  const lookTarget = new THREE.Vector3()
  let shot = SHOTS.title
  let open = true
  let launchTimer = 0
  let elapsed = 0
  // Dichterbij als er een muur tussen de camera en de auto staat
  let wallTimer = 0
  let freeDistance = Infinity
  let usedDistance = null

  renderer.toneMappingExposure = MENU_EXPOSURE

  return {
    setShot(name) {
      shot = SHOTS[name] ?? SHOTS.title
    },

    setOpen(isOpen) {
      open = isOpen
      launchTimer = isOpen ? 0 : LAUNCH_SECONDS
      if (isOpen) usedDistance = null
    },

    // Geeft true zolang deze camera het beeld bepaalt
    update(delta) {
      if (!open && launchTimer <= 0) return false
      elapsed += delta
      if (!open) launchTimer -= delta

      const goal = open ? shot : FOLLOW
      for (const key of Object.keys(now)) {
        now[key] = THREE.MathUtils.damp(now[key], goal[key], 2.6, delta)
      }
      renderer.toneMappingExposure = THREE.MathUtils.damp(
        renderer.toneMappingExposure,
        open ? MENU_EXPOSURE : FLIGHT_EXPOSURE,
        2,
        delta,
      )

      const width = window.innerWidth
      const height = window.innerHeight
      const narrow = width <= 640
      // Smal scherm: verder weg, anders past de auto er niet op
      const wanted = open ? now.radius * Math.max(1, (1.1 * height) / width) : now.radius
      // Heel traag heen en weer, zodat het beeld nooit stilstaat
      const drift = open && !calmMotion ? Math.sin(elapsed * 0.25) * 0.14 : 0
      const angle = car.rotation.y + now.angle + drift

      const cameraY = car.position.y + now.height
      wallTimer -= delta
      if (wallTimer <= 0) {
        wallTimer = 0.1
        freeDistance =
          collider.freeDistance(
            car.position.x,
            cameraY,
            car.position.z,
            Math.sin(angle),
            Math.cos(angle),
            wanted + 2,
          ) - 1
      }
      const allowed = Math.max(3.5, Math.min(wanted, freeDistance))
      usedDistance = THREE.MathUtils.damp(usedDistance ?? allowed, allowed, 8, delta)
      const distance = usedDistance

      camera.position.set(
        car.position.x + Math.sin(angle) * distance,
        cameraY,
        car.position.z + Math.cos(angle) * distance,
      )
      lookTarget.copy(car.position)
      lookTarget.y += now.lookY
      camera.lookAt(lookTarget)
      camera.fov = now.fov

      if (!open && launchTimer <= 0) {
        // Klaar: gewone volgcamera neemt over
        renderer.toneMappingExposure = FLIGHT_EXPOSURE
        camera.clearViewOffset()
      } else {
        // Op een gsm staat het menu onderaan, dus daar schuift de auto naar boven
        const mobileShift = now.shiftX > 0 ? -now.shiftX : now.shiftY
        const x = narrow ? 0 : now.shiftX
        const y = narrow ? mobileShift : now.shiftY
        camera.setViewOffset(width, height, -width * x, -height * y, width, height)
      }
      return true
    },
  }
}
