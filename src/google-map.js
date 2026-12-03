const MECHELEN = { lat: 51.0259, lng: 4.4776 }
const CALLBACK_NAME = '__carFlyGoogleMapsLoaded'
let googleMapsPromise

function loadGoogleMaps(apiKey) {
  if (!apiKey) {
    return Promise.reject(
      new Error('Stel VITE_GOOGLE_MAPS_API_KEY in om de kaart te laden.'),
    )
  }

  if (!googleMapsPromise) {
    googleMapsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      const params = new URLSearchParams({
        callback: CALLBACK_NAME,
        key: apiKey,
        loading: 'async',
        v: 'weekly',
      })

      window[CALLBACK_NAME] = () => {
        delete window[CALLBACK_NAME]
        if (window.google?.maps?.Map) {
          resolve(window.google.maps)
        } else {
          googleMapsPromise = undefined
          reject(new Error('Google Maps JavaScript API kon niet worden gestart.'))
        }
      }

      script.src = `https://maps.googleapis.com/maps/api/js?${params}`
      script.async = true
      script.onerror = () => {
        delete window[CALLBACK_NAME]
        script.remove()
        googleMapsPromise = undefined
        reject(new Error('Google Maps JavaScript API kon niet worden geladen.'))
      }

      document.head.append(script)
    })
  }

  return googleMapsPromise
}

export async function createGoogleMap(container, apiKey, onDestinationSelect) {
  container.classList.remove('map-error', 'mock-map')
  container.setAttribute('role', 'region')
  container.setAttribute('aria-label', 'Google Maps-kaart van Mechelen')
  container.textContent = 'Kaart wordt geladen…'

  const maps = await loadGoogleMaps(apiKey)
  container.textContent = ''

  const map = new maps.Map(container, {
    center: MECHELEN,
    zoom: 13,
    gestureHandling: 'greedy',
  })
  let marker = null

  map.addListener('click', ({ latLng }) => {
    if (latLng) {
      onDestinationSelect({ lat: latLng.lat(), lng: latLng.lng() })
    }
  })

  return {
    setDestination(destination) {
      if (!destination) {
        marker?.setMap(null)
        marker = null
        return
      }

      if (marker) {
        marker.setPosition(destination)
      } else {
        marker = new maps.Marker({
          map,
          position: destination,
          title: 'Gekozen bestemming',
          clickable: false,
        })
      }
    },
  }
}
