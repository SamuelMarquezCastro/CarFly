import './style.css'

import { createGoogleMap } from './google-map.js'
import { createMockMap } from './mock-map.js'
import { createScene } from './scene/create-scene.js'

const sceneCanvas = document.querySelector('#scene')
createScene(sceneCanvas)

const mapElement = document.querySelector('#map')
const mapToggle = document.querySelector('#map-toggle')

if (!(mapElement instanceof HTMLElement) || !(mapToggle instanceof HTMLButtonElement)) {
  throw new Error('Kaartweergave of kaartknop niet gevonden.')
}

const isDevelopment = import.meta.env.DEV
const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
let googleMapActive = false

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

  try {
    await createGoogleMap(mapElement, apiKey)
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
  createMockMap(mapElement)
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
