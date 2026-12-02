import './style.css'

import { createGoogleMap } from './google-map.js'

const mapElement = document.querySelector('#map')

if (!(mapElement instanceof HTMLElement)) {
  throw new Error('Google Maps-container #map niet gevonden.')
}

createGoogleMap(mapElement, import.meta.env.VITE_GOOGLE_MAPS_API_KEY)
