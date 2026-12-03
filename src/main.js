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
createScene(sceneCanvas)

const mapElement = document.querySelector('#map')
const destinationPanel = document.querySelector('#destination-panel')
const destinationCoordinates = document.querySelector('#destination-coordinates')
const destinationClear = document.querySelector('#destination-clear')
const destinationError = document.querySelector('#destination-error')

if (
  !(mapElement instanceof HTMLElement) ||
  !(destinationPanel instanceof HTMLElement) ||
  !(destinationCoordinates instanceof HTMLOutputElement) ||
  !(destinationClear instanceof HTMLButtonElement) ||
  !(destinationError instanceof HTMLElement)
) {
  throw new Error('Minimap of bestemmingsbediening niet gevonden.')
}

const mapController = createLeafletMap(mapElement, handleDestinationSelect)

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
  mapController.setDestination(destination)
})
