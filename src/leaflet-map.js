import L from 'leaflet'

const MECHELEN = [51.0259, 4.4776]
const OPENSTREETMAP_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const DESTINATION_ICON = L.divIcon({
  className: 'destination-marker-icon',
  html: '<span class="destination-marker"></span>',
  iconSize: [24, 32],
  iconAnchor: [12, 30],
})
const CAR_ICON = L.divIcon({
  className: 'car-direction-icon',
  html: '<span class="car-direction-arrow"></span>',
  iconSize: [24, 32],
  iconAnchor: [12, 16],
})

export function createLeafletMap(
  container,
  { onDestinationSelect, onFollowChange },
) {
  const map = L.map(container, {
    attributionControl: false,
    // Pijltjes zijn om te vliegen, niet om de kaart te schuiven
    keyboard: false,
  }).setView(MECHELEN, 15)

  L.control.attribution({ position: 'topright' }).addTo(map)
  L.tileLayer(OPENSTREETMAP_TILES, {
    attribution:
      '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>',
    maxZoom: 19,
  }).addTo(map)

  let marker = null
  let carMarker = null
  let carPosition = null
  let followingCar = true

  map.on('click', ({ latlng }) => {
    onDestinationSelect({ lat: latlng.lat, lng: latlng.lng })
  })

  map.on('dragstart', () => {
    if (followingCar) {
      followingCar = false
      onFollowChange(false)
    }
  })

  return {
    setDestination(destination) {
      if (!destination) {
        marker?.remove()
        marker = null
        return
      }

      const position = [destination.lat, destination.lng]
      if (marker) {
        marker.setLatLng(position)
      } else {
        marker = L.marker(position, {
          alt: 'Gekozen bestemming',
          icon: DESTINATION_ICON,
          interactive: false,
          keyboard: false,
        }).addTo(map)
      }
    },
    setCarState(position, heading) {
      carPosition = [position.lat, position.lng]
      if (!carMarker) {
        carMarker = L.marker(carPosition, {
          alt: '3D-auto',
          icon: CAR_ICON,
          interactive: false,
          keyboard: false,
          zIndexOffset: 1000,
        }).addTo(map)
      } else {
        carMarker.setLatLng(carPosition)
      }

      carMarker
        .getElement()
        ?.style.setProperty('--car-heading', `${heading}deg`)

      if (followingCar) {
        map.panTo(carPosition, { animate: false })
      }
    },
    setFollowingCar(following) {
      followingCar = following
      if (followingCar && carPosition) {
        map.setView(carPosition, map.getZoom(), { animate: false })
      }
      onFollowChange(followingCar)
    },
  }
}
