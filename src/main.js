import 'leaflet/dist/leaflet.css'
import './style.css'

import { createLeafletMap } from './leaflet-map.js'
import { createScene } from './scene/create-scene.js'
import {
  clearDestination,
  setDestination,
  subscribeToDestination,
} from './destination-state.js'

const sceneCanvas = document.querySelector('#scene')
// geo rekent 3D <-> kaart om; met 3D-tiles gebruikt die de exacte aardbol
// setDestination uit de scène toont de bestemming als lichtzuil in 3D
const { car, geo, setDestination: showDestinationIn3D } =
  createScene(sceneCanvas)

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

let currentDestination = null

function updateDestinationDistance() {
  if (!currentDestination) {
    flightDistance.textContent = 'Kies een bestemming'
    return
  }

  // Elke keer opnieuw omrekenen: zo wordt het exact zodra de 3D-tiles geplaatst zijn
  const destinationWorld = geo.latLngToWorld(
    currentDestination.lat,
    currentDestination.lng,
  )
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
  currentDestination = destination
  showDestinationIn3D(destination)
  mapController.setDestination(destination)
  updateDestinationDistance()
})

// Richting op de kaart in graden (0 = noorden, met de klok mee).
function headingFromLatLng(from, to) {
  const deltaNorth = to.lat - from.lat
  const deltaEast = (to.lng - from.lng) * Math.cos((to.lat * Math.PI) / 180)
  return (Math.atan2(deltaEast, deltaNorth) * 180) / Math.PI
}

let lastDistanceUpdate = 0

function updateCarOnMap(timestamp) {
  const { x, z } = car.position
  const position = geo.worldToLatLng(x, z)

  // Een punt 10 m voor de neus van de auto (vooruit is -z in de auto).
  // De pijl wijst naar dat punt, dus altijd in de kijkrichting van de auto,
  // ook als je achteruit rijdt of stilstaat en ronddraait.
  const noseX = x - Math.sin(car.rotation.y) * 10
  const noseZ = z - Math.cos(car.rotation.y) * 10
  const nose = geo.worldToLatLng(noseX, noseZ)
  const carHeading = headingFromLatLng(position, nose)

  mapController.setCarState(position, carHeading)

  if (timestamp - lastDistanceUpdate >= 200) {
    updateDestinationDistance()
    lastDistanceUpdate = timestamp
  }

  window.requestAnimationFrame(updateCarOnMap)
}

window.requestAnimationFrame(updateCarOnMap)