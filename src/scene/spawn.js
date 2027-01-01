// Zet de auto op straat op een gekozen startlocatie.
//
// Met 3D-tiles: we verplaatsen de hele wereld zodat de startplek op (0, 0, 0) ligt.
// Daarna wachten we tot er tiles onder de auto geladen zijn, meten met een straal
// hoe hoog de grond is, en schuiven de wereld zo dat de grond precies op y = 0 ligt.
// Zonder tiles (OSM-blokken): de grond ligt altijd op y = 0, dus meteen klaar.

// Hoogte waarop de auto wacht terwijl de stad laadt
const WAIT_HEIGHT = 80
// Twee metingen na elkaar moeten bijna gelijk zijn, anders laadt de stad nog
const STABLE_DIFFERENCE = 1
const MEASURE_INTERVAL = 0.5
// Eerst even wachten, zodat de tiles van de nieuwe plek zeker beginnen te laden
const MIN_WAIT = 1.5
// Duurt het laden langer? Dan nemen we de laatste meting
const MAX_WAIT = 25
// Nog altijd geen stad (bv. geen internet of fout token)? Dan toch laten vliegen
const GIVE_UP = 40

export function createSpawner({ car, photoTiles, geo, findOpenDirection }) {
  let waiting = false
  let timer = 0
  let elapsed = 0
  let lastMeasure = null
  let target = null

  function placeOnGround(x, z, y) {
    car.position.set(x, y, z)
    // Kijk naar de kant met de meeste plaats, zodat je meteen kan rijden
    car.rotation.set(0, findOpenDirection(car.position), 0)
    car.userData.altitude = 0
    car.userData.frozen = false
    waiting = false
  }

  return {
    // location = { lat, lng, mechelen }
    spawnAt(location) {
      if (photoTiles) {
        photoTiles.setOrigin(location.lat, location.lng)
        car.position.set(0, WAIT_HEIGHT, 0)
        car.rotation.set(0, 0, 0)
        car.userData.frozen = true
        waiting = true
        timer = 0
        elapsed = 0
        lastMeasure = null
        target = location
        return true
      }

      // Zonder tiles kennen we enkel Mechelen
      if (!location.mechelen) {
        console.warn(`${location.name} werkt enkel met 3D-tiles; we starten in Mechelen.`)
        return false
      }
      const { x, z } = geo.latLngToWorld(location.lat, location.lng)
      placeOnGround(x, z, 0)
      return true
    },

    // true zolang de auto nog op de stad wacht
    isWaiting() {
      return waiting
    },

    update(delta) {
      if (!waiting) return

      elapsed += delta
      timer -= delta
      if (timer > 0) return
      timer = MEASURE_INTERVAL

      if (elapsed < MIN_WAIT) return

      const groundY = photoTiles.groundHeightAt(0, 0)
      if (groundY === null) {
        if (elapsed > GIVE_UP) {
          console.warn('Geen 3D-stad gevonden op de startplek; je start in de lucht.')
          placeOnGround(0, 0, 0)
        }
        return
      }

      // Grove tiles kunnen tientallen meters fout zitten: pas meten als alles geladen is
      if (!photoTiles.isLoaded() && elapsed < MAX_WAIT) {
        lastMeasure = null
        return
      }

      const stable =
        lastMeasure !== null && Math.abs(groundY - lastMeasure) < STABLE_DIFFERENCE
      lastMeasure = groundY

      if (stable || elapsed > MAX_WAIT) {
        // Wereld verschuiven zodat de gemeten grond op y = 0 komt
        photoTiles.setOrigin(
          target.lat,
          target.lng,
          photoTiles.getOriginHeight() + groundY,
        )
        placeOnGround(0, 0, 0)
      }
    },
  }
}
