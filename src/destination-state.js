const STORAGE_KEY = 'carfly.destination'
const listeners = new Set()

function isValidDestination(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    Number.isFinite(value.lat) &&
    value.lat >= -90 &&
    value.lat <= 90 &&
    Number.isFinite(value.lng) &&
    value.lng >= -180 &&
    value.lng <= 180
  )
}

function readStoredDestination() {
  const storedValue = localStorage.getItem(STORAGE_KEY)
  if (storedValue === null) {
    return null
  }

  let destination
  try {
    destination = JSON.parse(storedValue)
  } catch (error) {
    console.error('Ongeldige opgeslagen bestemming verwijderd:', error)
    localStorage.removeItem(STORAGE_KEY)
    return null
  }

  if (!isValidDestination(destination)) {
    console.error('Ongeldige opgeslagen bestemmingscoördinaten verwijderd.')
    localStorage.removeItem(STORAGE_KEY)
    return null
  }

  return { lat: destination.lat, lng: destination.lng }
}

let destination = readStoredDestination()

function notifyListeners() {
  const currentDestination = getDestination()
  listeners.forEach((listener) => listener(currentDestination))
}

export function getDestination() {
  return destination ? { ...destination } : null
}

export function setDestination(nextDestination) {
  if (!isValidDestination(nextDestination)) {
    throw new TypeError('De bestemmingscoördinaten zijn ongeldig.')
  }

  const value = { lat: nextDestination.lat, lng: nextDestination.lng }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
  destination = value
  notifyListeners()
}

export function clearDestination() {
  localStorage.removeItem(STORAGE_KEY)
  destination = null
  notifyListeners()
}

export function subscribeToDestination(listener) {
  listeners.add(listener)
  listener(getDestination())

  return () => listeners.delete(listener)
}
