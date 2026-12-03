import './style.css'

import { createGoogleMap } from './google-map.js'
import { createMockMap } from './mock-map.js'
import { createScene } from './scene/create-scene.js'
import {
  clearDestination,
  getDestination,
  setDestination,
  subscribeToDestination,
} from './destination-state.js'

const sceneCanvas = document.querySelector('#scene')
createScene(sceneCanvas)

const mapElement = document.querySelector('#map')
const mapToggle = document.querySelector('#map-toggle')
const destinationPanel = document.querySelector('#destination-panel')
const destinationCoordinates = document.querySelector('#destination-coordinates')
const destinationClear = document.querySelector('#destination-clear')
const destinationError = document.querySelector('#destination-error')

if (
  !(mapElement instanceof HTMLElement) ||
  !(mapToggle instanceof HTMLButtonElement) ||
  !(destinationPanel instanceof HTMLElement) ||
  !(destinationCoordinates instanceof HTMLOutputElement) ||
  !(destinationClear instanceof HTMLButtonElement) ||
  !(destinationError instanceof HTMLElement)
) {
  throw new Error('Kaartweergave of bestemmingsbediening niet gevonden.')
}

const isDevelopment = import.meta.env.DEV
const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
let googleMapActive = false
let mapController = null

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

subscribeToDestination((destination) => {
  destinationPanel.hidden = !destination
  if (destination) {
    destinationCoordinates.textContent =
      `Lat ${destination.lat.toFixed(6)} · Lng ${destination.lng.toFixed(6)}`
  } else {
    destinationCoordinates.textContent = ''
  }

  mapController?.setDestination(destination)
})

destinationClear.addEventListener('click', () => {
  destinationError.hidden = true

  try {
    clearDestination()
  } catch (error) {
    showDestinationError(error)
  }
})

function showGoogleMapsError(error) {
  const message = error instanceof Error ? error.message : String(error)
  console.error('Google Maps kon niet worden weergegeven:', error)
  mapElement.classList.add('map-error')
  mapElement.textContent = `Google Maps niet beschikbaar: ${message}`
}

async function enableGoogleMaps() {
  mapToggle.disabled = true
  mapToggle.textContent = 'Google Maps wordt geladen…'
  mapElement.classList.remove('map-error')
  mapController = null

  try {
    mapController = await createGoogleMap(mapElement, apiKey, handleDestinationSelect)
    mapController.setDestination(getDestination())
    googleMapActive = true
    mapToggle.textContent = 'Mockkaart tonen'
  } catch (error) {
    showGoogleMapsError(error)
    mapToggle.textContent = 'Opnieuw proberen'
  } finally {
    mapToggle.disabled = false
  }
}

if (isDevelopment) {
  mapController = createMockMap(mapElement, handleDestinationSelect)
  mapController.setDestination(getDestination())
  mapToggle.hidden = false
  mapToggle.addEventListener('click', () => {
    if (googleMapActive) {
      window.location.reload()
      return
    }

    void enableGoogleMaps()
  })
} else {
  void enableGoogleMaps()
}
