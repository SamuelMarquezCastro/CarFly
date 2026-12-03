import 'leaflet/dist/leaflet.css'
import './style.css'

import { createLeafletMap } from './leaflet-map.js'
import { latLngToWorld, worldToLatLng } from './geo.js'
import { createScene } from './scene/create-scene.js'
import {
  clearDestination,
  setDestination,
  subscribeToDestination,
} from './destination-state.js'

const sceneCanvas = document.querySelector('#scene')
const { car } = createScene(sceneCanvas)

const mapElement = document.querySelector('#map')
const flightDistance = document.querySelector('#flight-distance')
const followCarButton = document.querySelector('#follow-car')
const destinationPanel = document.querySelector('#destination-panel')
const destinationCoordinates = document.querySelector('#destination-coordinates')
const destinationClear = document.querySelector('#destination-clear')
const destinationError = document.querySelector('#destination-error')

if (
  !(mapElement instanceof HTMLElement) ||
  !(flightDistance instanceof HTMLOutputElement) ||
  !(followCarButton instanceof HTMLButtonElement) ||
  !(destinationPanel instanceof HTMLElement) ||
  !(destinationCoordinates instanceof HTMLOutputElement) ||
  !(destinationClear instanceof HTMLButtonElement) ||
  !(destinationError instanceof HTMLElement)
) {
  throw new Error('Minimap of bestemmingsbediening niet gevonden.')
}

const mapController = createLeafletMap(mapElement, {
  onDestinationSelect: handleDestinationSelect,
  onFollowChange: (following) => {
    followCarButton.hidden = following
  },
})

followCarButton.addEventListener('click', () => {
  mapController.setFollowingCar(true)
})

function showDestinationError(error) {
  const message = error instanceof Error ? error.message : String(error)
  console.error('Bestemming kon niet worden bijgewerkt:', error)
  destinationError.textContent = `Bestemming niet opgeslagen: ${message}`
  destinationError.hidden = false
}

function handleDestinationSelect(destination) {
  destinationError.hidden = true

  try {
    setDestination(destination)
  } catch (error) {
    showDestinationError(error)
  }
}

function formatDistance(distance) {
  if (distance < 1000) {
    return `${Math.round(distance)} m`
  }

  return `${(distance / 1000).toFixed(1).replace('.', ',')} km`
}

let destinationWorld = null

function updateDestinationDistance() {
  if (!destinationWorld) {
    flightDistance.textContent = 'Kies een bestemming'
    return
  }

  const distance = Math.hypot(
    car.position.x - destinationWorld.x,
    car.position.z - destinationWorld.z,
  )
  const formattedDistance = formatDistance(distance)

  if (flightDistance.textContent !== formattedDistance) {
    flightDistance.textContent = formattedDistance
  }
}

destinationClear.addEventListener('click', () => {
  destinationError.hidden = true

  try {
    clearDestination()
  } catch (error) {
    showDestinationError(error)
  }
})

subscribeToDestination((destination) => {
  destinationPanel.hidden = !destination
  destinationCoordinates.textContent = destination
    ? `Lat ${destination.lat.toFixed(6)} · Lng ${destination.lng.toFixed(6)}`
    : ''
  destinationWorld = destination
    ? latLngToWorld(destination.lat, destination.lng)
    : null
  mapController.setDestination(destination)
  updateDestinationDistance()
})

function headingFromMovement(deltaX, deltaZ) {
  return (Math.atan2(deltaX, -deltaZ) * 180) / Math.PI
}

let lastCarPosition = { x: car.position.x, z: car.position.z }
let carHeading = ((-car.rotation.y * 180) / Math.PI) % 360
let lastDistanceUpdate = 0

function updateCarOnMap(timestamp) {
  const { x, z } = car.position
  const deltaX = x - lastCarPosition.x
  const deltaZ = z - lastCarPosition.z

  if (deltaX !== 0 || deltaZ !== 0) {
    carHeading = headingFromMovement(deltaX, deltaZ)
  }

  lastCarPosition = { x, z }
  const position = worldToLatLng(x, z)
  mapController.setCarState(position, carHeading)

  if (timestamp - lastDistanceUpdate >= 200) {
    updateDestinationDistance()
    lastDistanceUpdate = timestamp
  }

  window.requestAnimationFrame(updateCarOnMap)
}

window.requestAnimationFrame(updateCarOnMap)
