// Startlocaties voor de snelkeuzes. Later kan Samuel hier ook zoekresultaten
// (geocoding) aan toevoegen, met dezelfde vorm: { id, name, lat, lng }.
// mechelen: true = ligt in Mechelen en werkt dus ook zonder 3D-tiles (OSM-blokken).

export const START_LOCATIONS = [
  {
    id: 'grote-markt',
    name: 'Grote Markt',
    // Midden op het plein, met plaats rondom voor de camera
    lat: 51.02797,
    lng: 4.48057,
    mechelen: true,
  },
  {
    id: 'thomas-more',
    name: 'Thomas More',
    // Open plek vlak bij Campus De Vest (Zandpoortvest 60)
    lat: 51.02332,
    lng: 4.48736,
    mechelen: true,
  },
  {
    id: 'times-square',
    name: 'Times Square',
    lat: 40.75797,
    lng: -73.98554,
    mechelen: false,
  },
]

export const DEFAULT_START = START_LOCATIONS[0]

export function findStartLocation(id) {
  return START_LOCATIONS.find((location) => location.id === id) ?? null
}
