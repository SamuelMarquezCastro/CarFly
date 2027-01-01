// Opdrachten en plekken. Een opdracht is een lijst van stops die je na elkaar aanvliegt:
// { type, stops: [{ kind, name, lat, lng }] }
// Zo kan dezelfde opdracht later ook uit de API komen (missie delen met een vriend).

const PLACES = [
  // Mechelen: open plekken, gecontroleerd met de gebouwen uit OpenStreetMap
  { name: 'Grote Markt', lat: 51.02797, lng: 4.48057 },
  { name: 'Thomas More', lat: 51.02332, lng: 4.48736 },
  { name: 'Brusselpoort', lat: 51.02174, lng: 4.47366 },
  { name: 'Het Anker', lat: 51.03169, lng: 4.47258 },
  { name: 'Sint-Romboutstoren', lat: 51.02922, lng: 4.47917 },
  { name: 'Hof van Busleyden', lat: 51.03095, lng: 4.48223 },
  { name: 'Hanswijkbasiliek', lat: 51.02247, lng: 4.48587 },
  { name: 'Begijnhofkerk', lat: 51.03176, lng: 4.47568 },
  // New York
  { name: 'Times Square', lat: 40.75797, lng: -73.98554 },
  { name: 'Bryant Park', lat: 40.75389, lng: -73.98389 },
  { name: 'Columbus Circle', lat: 40.7681, lng: -73.9819 },
  { name: 'Rockefeller Center', lat: 40.7587, lng: -73.9787 },
  { name: 'Grand Army Plaza', lat: 40.7645, lng: -73.9735 },
]

const MIN_LEG = 300
const MAX_LEG = 1400

export function distanceBetween(a, b) {
  const north = (b.lat - a.lat) * 110540
  const east = (b.lng - a.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(north, east)
}

function pickPlace(from, avoid = []) {
  const options = PLACES.filter((place) => {
    const distance = distanceBetween(from, place)
    return distance > MIN_LEG && distance < MAX_LEG && !avoid.includes(place.name)
  })
  if (options.length > 0) return options[Math.floor(Math.random() * options.length)]

  // Geen bekende plek in de buurt: een punt op 600 m in een willekeurige richting
  const angle = Math.random() * Math.PI * 2
  return {
    name: 'Landingspunt',
    lat: from.lat + (Math.cos(angle) * 600) / 110540,
    lng:
      from.lng +
      (Math.sin(angle) * 600) / (111320 * Math.cos((from.lat * Math.PI) / 180)),
  }
}

// avoid = namen van plekken die je net had, zodat de volgende opdracht anders is
export function planMission(type, from, avoid = []) {
  if (type === 'package') {
    return { type, stops: [{ kind: 'deliver', ...pickPlace(from, avoid) }] }
  }
  if (type === 'friend') {
    const pickup = pickPlace(from, avoid)
    const dropoff = pickPlace(pickup, [...avoid, pickup.name])
    return {
      type,
      stops: [
        { kind: 'pickup', ...pickup },
        { kind: 'dropoff', ...dropoff },
      ],
    }
  }
  return { type: 'free', stops: [] }
}

// Speler klikt zelf een bestemming aan op de kaart: die vervangt de laatste stop
export function withCustomDestination(mission, stopIndex, latLng) {
  const kinds = { package: 'deliver', friend: 'dropoff', free: 'visit' }
  const custom = {
    kind: kinds[mission.type],
    name: 'Jouw bestemming',
    lat: latLng.lat,
    lng: latLng.lng,
  }
  const waitingFriend = mission.stops[stopIndex]?.kind === 'pickup'
  return {
    type: mission.type,
    stops: waitingFriend ? [mission.stops[stopIndex], custom] : [custom],
  }
}
