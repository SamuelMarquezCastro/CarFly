<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import FlightHud from './components/FlightHud.vue'
import MiniMap from './components/MiniMap.vue'
import DestinationPanel from './components/DestinationPanel.vue'
import FlightResult from './components/FlightResult.vue'
import StartScreen from './components/StartScreen.vue'
import { DEFAULT_START, START_LOCATIONS, findStartLocation } from './start-locations.js'
import { createScene } from './scene/create-scene.js'
import {
  clearDestination,
  setDestination,
  subscribeToDestination,
} from './destination-state.js'

const sceneCanvas = ref(null)
// false = startscherm open, true = aan het vliegen
const started = ref(false)
// true zolang de 3D-stad op de startplek nog laadt
const cityLoading = ref(false)
// Zelfde startplek als de 3D-scène: ?start=... uit de URL, of de Grote Markt
const initialLocation =
  findStartLocation(new URLSearchParams(window.location.search).get('start')) ??
  DEFAULT_START
const destination = ref(null)
const destinationError = ref('')
const distance = ref('Kies een bestemming')
const carState = ref({ position: null, heading: 0 })

let sceneController = null
let unsubscribeDestination = null
let animationFrameId = null
let lastDistanceUpdate = 0

function formatDistance(distanceInMeters) {
  if (distanceInMeters < 1000) {
    return `${Math.round(distanceInMeters)} m`
  }

  return `${(distanceInMeters / 1000).toFixed(1).replace('.', ',')} km`
}

function headingFromLatLng(from, to) {
  const deltaNorth = to.lat - from.lat
  const deltaEast = (to.lng - from.lng) * Math.cos((to.lat * Math.PI) / 180)
  return (Math.atan2(deltaEast, deltaNorth) * 180) / Math.PI
}

function updateDestinationDistance() {
  if (!destination.value || !sceneController) {
    distance.value = 'Kies een bestemming'
    return
  }

  const destinationWorld = sceneController.geo.latLngToWorld(
    destination.value.lat,
    destination.value.lng,
  )
  const distanceInMeters = Math.hypot(
    sceneController.car.position.x - destinationWorld.x,
    sceneController.car.position.z - destinationWorld.z,
  )
  distance.value = formatDistance(distanceInMeters)
}

function showDestinationError(error) {
  const message = error instanceof Error ? error.message : String(error)
  console.error('Bestemming kon niet worden bijgewerkt:', error)
  destinationError.value = `Bestemming niet opgeslagen: ${message}`
}

function handleDestinationSelect(nextDestination) {
  destinationError.value = ''

  try {
    setDestination(nextDestination)
  } catch (error) {
    showDestinationError(error)
  }
}

function handleDestinationClear() {
  destinationError.value = ''

  try {
    clearDestination()
  } catch (error) {
    showDestinationError(error)
  }
}

// Andere startplek gekozen in het menu: de stad erachter verandert mee
function handleStartPreview(location) {
  sceneController?.spawnAt(location)
}

// Andere rij in het menu: de camera toont een ander shot van de auto
function handleMenuRow(row) {
  sceneController?.setMenuShot(row)
}

function handleStart({ location }) {
  // Een bewaarde bestemming aan de andere kant van de wereld kan je niet bereiken
  // (1 graad is ongeveer 100 km)
  if (
    destination.value &&
    Math.abs(destination.value.lat - location.lat) +
      Math.abs(destination.value.lng - location.lng) >
      1
  ) {
    handleDestinationClear()
  }

  started.value = true
  sceneController?.setMenuOpen(false)
}

function updateCarOnMap(timestamp) {
  if (sceneController) {
    const { x, z } = sceneController.car.position
    const position = sceneController.geo.worldToLatLng(x, z)
    const noseX = x - Math.sin(sceneController.car.rotation.y) * 10
    const noseZ = z - Math.cos(sceneController.car.rotation.y) * 10
    const nose = sceneController.geo.worldToLatLng(noseX, noseZ)
    const heading = headingFromLatLng(position, nose)

    carState.value = { position, heading }
    cityLoading.value = sceneController.isLoading()

    if (timestamp - lastDistanceUpdate >= 200) {
      updateDestinationDistance()
      lastDistanceUpdate = timestamp
    }
  }

  animationFrameId = window.requestAnimationFrame(updateCarOnMap)
}

onMounted(() => {
  sceneController = createScene(sceneCanvas.value)

  unsubscribeDestination = subscribeToDestination((nextDestination) => {
    destination.value = nextDestination
    sceneController.setDestination(nextDestination)
    updateDestinationDistance()
  })

  animationFrameId = window.requestAnimationFrame(updateCarOnMap)
})

onBeforeUnmount(() => {
  unsubscribeDestination?.()
  if (animationFrameId !== null) {
    window.cancelAnimationFrame(animationFrameId)
  }
})
</script>

<template>
  <main id="app">
    <canvas id="scene" ref="sceneCanvas" aria-hidden="true"></canvas>

    <section
      id="map-widget"
      aria-label="Minimap"
      :style="{ visibility: started ? 'visible' : 'hidden' }"
    >
      <FlightHud :distance="distance" />
      <MiniMap
        :destination="destination"
        :car-state="carState"
        @destination-select="handleDestinationSelect"
      />
      <DestinationPanel
        :destination="destination"
        :error-message="destinationError"
        @clear="handleDestinationClear"
      />
    </section>

    <FlightResult :destination="destination" />

    <Transition name="start-fade">
      <StartScreen
        v-if="!started"
        :locations="START_LOCATIONS"
        :initial-location-id="initialLocation.id"
        :loading="cityLoading"
        @focus-row="handleMenuRow"
        @preview="handleStartPreview"
        @start="handleStart"
      />
    </Transition>
  </main>
</template>

<style>
.start-fade-leave-active {
  transition: opacity 0.6s ease;
}

.start-fade-leave-to {
  opacity: 0;
}
</style>
