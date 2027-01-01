// Houdt één opdracht bij: welke stop is de volgende, ben je geland, en hoe goed deed je het?
// Het resultaat sturen we later naar onze API (MongoDB).

import { PAD_RADIUS } from './platforms.js'

// Geland = op het platform, bijna op het dek en bijna stil
const LANDING_RADIUS = PAD_RADIUS
const LANDING_ALTITUDE = 2.5
const LANDING_SPEED = 8
// Je moet eerst echt vliegen voor een landing telt
const TAKEOFF_ALTITUDE = 5

// Score: maximaal 5000 voor tijd, 3000 voor precisie, plus een bonus per ring
const TIME_POINTS = 5000
const PRECISION_POINTS = 3000
export const RING_BONUS = 500
export const CRASH_PENALTY = 250

// Richttijd voor een stuk: aan ongeveer 115 km/u, plus tijd om op te stijgen en te landen
function parTime(distanceM) {
  return distanceM / 32 + 15
}

function medalFor(score, maxScore) {
  const ratio = score / maxScore
  if (ratio >= 0.85) return 'goud'
  if (ratio >= 0.65) return 'zilver'
  if (ratio >= 0.4) return 'brons'
  return null
}

const round1 = (value) => Math.round(value * 10) / 10

export function createMissionRunner() {
  let run = null

  return {
    start(mission, car) {
      run = {
        mission,
        stopIndex: 0,
        flying: false,
        clockRunning: false,
        durationSec: 0,
        parSec: 0,
        topSpeed: 0,
        distanceM: 0,
        maxAltitudeM: 0,
        landingErrors: [],
        ringsHit: 0,
        ringsTotal: 0,
        crashes: 0,
        lastX: car.position.x,
        lastZ: car.position.z,
      }
    },

    clear() {
      run = null
    },

    get mission() {
      return run?.mission ?? null
    },
    get stopIndex() {
      return run?.stopIndex ?? 0
    },
    get stop() {
      return run?.mission.stops[run.stopIndex] ?? null
    },
    get durationSec() {
      return run?.durationSec ?? 0
    },
    get ringsHit() {
      return run?.ringsHit ?? 0
    },
    get ringsTotal() {
      return run?.ringsTotal ?? 0
    },

    // Nieuw stuk van de route begint
    addLeg(distanceM, ringCount) {
      run.parSec += parTime(distanceM)
      run.ringsTotal += ringCount
    },
    addRings(count) {
      if (run) run.ringsHit += count
    },
    addCrash() {
      if (run) run.crashes += 1
    },

    // target = { x, z } van de huidige stop, of null bij vrije vlucht.
    // Geeft null, { type: 'stop', stop } of { type: 'finished', result }
    update(delta, car, target) {
      if (!run) return null

      const speed = Math.abs(car.userData.speed ?? 0)
      const altitude = car.userData.altitude ?? car.position.y

      // De klok start pas als je vertrekt
      if (speed > 1 || altitude > 1) run.clockRunning = true
      if (!run.clockRunning) return null

      run.durationSec += delta
      run.topSpeed = Math.max(run.topSpeed, speed)
      run.distanceM += Math.hypot(car.position.x - run.lastX, car.position.z - run.lastZ)
      run.maxAltitudeM = Math.max(run.maxAltitudeM, car.position.y)
      run.lastX = car.position.x
      run.lastZ = car.position.z
      if (altitude > TAKEOFF_ALTITUDE) run.flying = true

      if (!target || !run.flying) return null
      const error = Math.hypot(car.position.x - target.x, car.position.z - target.z)
      const landed =
        error < LANDING_RADIUS && altitude < LANDING_ALTITUDE && speed < LANDING_SPEED
      if (!landed) return null

      const stop = run.mission.stops[run.stopIndex]
      run.landingErrors.push(error)
      run.flying = false

      if (run.stopIndex < run.mission.stops.length - 1) {
        run.stopIndex += 1
        return { type: 'stop', stop }
      }

      const averageError =
        run.landingErrors.reduce((sum, value) => sum + value, 0) / run.landingErrors.length
      // Op of onder de richttijd: bijna alles. Dubbel zo traag: niets.
      const timeFactor = Math.min(
        1,
        Math.max(0, (2 * run.parSec - run.durationSec) / (1.2 * run.parSec)),
      )
      const timePoints = Math.round(TIME_POINTS * timeFactor)
      const precisionPoints = Math.round(
        PRECISION_POINTS * (1 - averageError / LANDING_RADIUS),
      )
      const ringPoints = run.ringsHit * RING_BONUS
      const crashPoints = run.crashes * CRASH_PENALTY
      const score = Math.max(0, timePoints + precisionPoints + ringPoints - crashPoints)
      const maxScore = TIME_POINTS + PRECISION_POINTS + run.ringsTotal * RING_BONUS

      const result = {
        type: run.mission.type,
        destination: { name: stop.name, lat: stop.lat, lng: stop.lng },
        durationSec: round1(run.durationSec),
        topSpeedKmh: Math.round(run.topSpeed * 3.6),
        avgSpeedKmh: Math.round((run.distanceM / run.durationSec) * 3.6),
        distanceM: Math.round(run.distanceM),
        maxAltitudeM: Math.round(run.maxAltitudeM),
        landingErrorM: round1(averageError),
        ringsHit: run.ringsHit,
        ringsTotal: run.ringsTotal,
        crashes: run.crashes,
        timePoints,
        precisionPoints,
        ringPoints,
        crashPoints,
        score,
        medal: medalFor(score, maxScore),
      }
      run = null
      return { type: 'finished', result }
    },
  }
}
