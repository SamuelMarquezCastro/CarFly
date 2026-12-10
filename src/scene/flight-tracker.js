// Houdt de gegevens van één vlucht bij en herkent wanneer je geland bent.
// Deze gegevens sturen we later naar onze API (MongoDB).

// Geland = binnen 30 m van de bestemming, lager dan 12 m en bijna stil
const LANDING_RADIUS = 30
const LANDING_HEIGHT = 12
const LANDING_SPEED = 8

function calculateScore(durationSec, landingErrorM) {
  // Sneller en preciezer landen = meer punten
  return Math.max(0, Math.round(10000 - durationSec * 25 - landingErrorM * 80))
}

export function createFlightTracker() {
  let active = false
  let stats = null
  let lastX = 0
  let lastZ = 0

  return {
    start(car) {
      stats = {
        durationSec: 0,
        topSpeedKmh: 0,
        distanceM: 0,
        maxAltitudeM: car.position.y,
      }
      lastX = car.position.x
      lastZ = car.position.z
      active = true
    },

    stop() {
      active = false
    },

    // Geeft het resultaat terug op het moment dat je landt, anders null
    update(delta, car, target) {
      if (!active || !target) return null

      const speed = Math.abs(car.userData.speed ?? 0)

      stats.durationSec += delta
      stats.topSpeedKmh = Math.max(stats.topSpeedKmh, speed * 3.6)
      stats.distanceM += Math.hypot(car.position.x - lastX, car.position.z - lastZ)
      stats.maxAltitudeM = Math.max(stats.maxAltitudeM, car.position.y)
      lastX = car.position.x
      lastZ = car.position.z

      const distanceToTarget = Math.hypot(
        car.position.x - target.x,
        car.position.z - target.z,
      )
      const landed =
        distanceToTarget < LANDING_RADIUS &&
        car.position.y < LANDING_HEIGHT &&
        speed < LANDING_SPEED

      if (!landed) return null

      active = false
      return {
        durationSec: Math.round(stats.durationSec * 10) / 10,
        topSpeedKmh: Math.round(stats.topSpeedKmh),
        distanceM: Math.round(stats.distanceM),
        maxAltitudeM: Math.round(stats.maxAltitudeM),
        landingErrorM: Math.round(distanceToTarget * 10) / 10,
        score: calculateScore(stats.durationSec, distanceToTarget),
      }
    },
  }
}