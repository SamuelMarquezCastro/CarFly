import L from 'leaflet'

const MECHELEN = [51.0259, 4.4776]
const OPENSTREETMAP_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const DESTINATION_ICON = L.divIcon({
  className: 'destination-marker-icon',
  html: '<span class="destination-marker"></span>',
  iconSize: [24, 32],
  iconAnchor: [12, 30],
})

export function createLeafletMap(container, onDestinationSelect) {
  const map = L.map(container, { attributionControl: false }).setView(MECHELEN, 13)

  L.control.attribution({ position: 'topright' }).addTo(map)
  L.tileLayer(OPENSTREETMAP_TILES, {
    attribution:
      '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>',
    maxZoom: 19,
  }).addTo(map)

  let marker = null
  map.on('click', ({ latlng }) => {
    onDestinationSelect({ lat: latlng.lat, lng: latlng.lng })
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
  }
}
