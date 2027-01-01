<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import FlightHud from './components/FlightHud.vue'
import MiniMap from './components/MiniMap.vue'
import FlightResult from './components/FlightResult.vue'
import StartScreen from './components/StartScreen.vue'
import TouchControls from './components/TouchControls.vue'
import { DEFAULT_START, START_LOCATIONS, findStartLocation } from './start-locations.js'
import { planMission, withCustomDestination } from './missions.js'
import { createScene } from './scene/create-scene.js'

const sceneCanvas = ref(null)
// menu = startscherm, flying = aan het vliegen, landed = resultaat in beeld
const screen = ref('menu')
// Het titelscherm tonen we enkel de eerste keer
const skipTitle = ref(false)
// true zolang de 3D-stad op de startplek nog laadt
const cityLoading = ref(false)
// Zelfde startplek als de 3D-scène: ?start=... uit de URL, of de Grote Markt
const startLocation = ref(
  findStartLocation(new URLSearchParams(window.location.search).get('start')) ??
    DEFAULT_START,
)
const pilot = ref('')
const flightType = ref('package')

const telemetry = shallowRef(null)
const carState = shallowRef({ position: null, heading: 0 })
const result = shallowRef(null)
const previousBest = ref(0)
const notice = shallowRef(null)
const muted = ref(false)
const showFps = ref(false)

// De stop waar je nu naartoe vliegt; dit is ook de marker op de minimap
const destination = computed(() => telemetry.value?.stop ?? null)

let sceneController = null
let animationFrameId = null
let lastHudUpdate = 0
let noticeTimer = null
let noticeId = 0

function headingFromLatLng(from, to) {
  const deltaNorth = to.lat - from.lat
  const deltaEast = (to.lng - from.lng) * Math.cos((to.lat * Math.PI) / 180)
  return (Math.atan2(deltaEast, deltaNorth) * 180) / Math.PI
}

function carPosition() {
  const { x, z } = sceneController.car.position
  return sceneController.geo.worldToLatLng(x, z)
}

function readBest(type) {
  try {
    return Number(localStorage.getItem(`carfly.best.${type}`)) || 0
  } catch {
    return 0
  }
}

function saveBest(type, score) {
  try {
    localStorage.setItem(`carfly.best.${type}`, String(score))
  } catch {
    // Opslag geblokkeerd: dan onthouden we het record niet
  }
}

function fly(mission) {
  result.value = null
  screen.value = 'flying'
  sceneController.startMission(mission)
}

// --- Startscherm ---

// Andere startplek gekozen in het menu: de stad erachter verandert mee
function handleStartPreview(location) {
  sceneController?.spawnAt(location)
}

// Andere rij in het menu: de camera toont een ander shot van de auto
function handleMenuRow(row) {
  sceneController?.setMenuShot(row)
}

function handleStart(choice) {
  pilot.value = choice.pilot
  flightType.value = choice.flightType
  startLocation.value = choice.location
  fly(planMission(choice.flightType, carPosition()))
}

function openMenu() {
  result.value = null
  skipTitle.value = true
  screen.value = 'menu'
  sceneController.openMenu(startLocation.value)
}

// --- Tijdens de vlucht ---

// Klik op de minimap: zelf een bestemming kiezen
function handleDestinationSelect(latLng) {
  const { mission, stopIndex } = sceneController.getTelemetry()
  if (screen.value !== 'flying' || !mission) return
  sceneController.startMission(withCustomDestination(mission, stopIndex, latLng))
}

function toggleSound() {
  muted.value = !muted.value
  sceneController.setMuted(muted.value)
}

function handleTouchInput(values) {
  sceneController?.setTouchInput(values)
}

function handleNotice(event) {
  notice.value = { id: ++noticeId, ...event.detail }
  window.clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => {
    notice.value = null
  }, 2200)
}

// Na een klik op een knop van de HUD moeten de vliegtoetsen meteen weer werken
function releaseFocus(event) {
  if (screen.value === 'flying') event.target.closest('button')?.blur()
}

function handleKeydown(event) {
  if (screen.value !== 'flying' || event.repeat) return
  if (event.code === 'Escape') openMenu()
  if (event.code === 'KeyM') toggleSound()
  if (event.code === 'KeyF') showFps.value = !showFps.value
}

// --- Na de landing ---

function handleFlightFinished(event) {
  const finished = {
    ...event.detail,
    pilot: pilot.value,
    start: startLocation.value.name,
  }
  previousBest.value = readBest(finished.type)
  if (finished.score > previousBest.value) saveBest(finished.type, finished.score)
  // Hier komt later: POST /api/flights
  result.value = finished
  notice.value = null
  screen.value = 'landed'
}

function handleNext() {
  // Niet meteen terug naar de plek waar je net bent
  fly(planMission(flightType.value, carPosition(), [result.value.destination.name]))
}

function handleAgain() {
  result.value = null
  screen.value = 'flying'
  sceneController.restartMission()
}

// --- Elk frame: gegevens uit de 3D-scène naar de schermen ---

function updateInterface(timestamp) {
  const position = carPosition()
  const { x, z } = sceneController.car.position
  const angle = sceneController.car.rotation.y
  const nose = sceneController.geo.worldToLatLng(
    x - Math.sin(angle) * 10,
    z - Math.cos(angle) * 10,
  )
  carState.value = { position, heading: headingFromLatLng(position, nose) }

  // 15 keer per seconde is genoeg voor cijfers, en lichter dan elk frame
  if (timestamp - lastHudUpdate >= 66) {
    lastHudUpdate = timestamp
    cityLoading.value = sceneController.isLoading()
    telemetry.value = sceneController.getTelemetry()
  }

  animationFrameId = window.requestAnimationFrame(updateInterface)
}

onMounted(() => {
  sceneController = createScene(sceneCanvas.value)
  muted.value = sceneController.isMuted()
  window.addEventListener('carfly:notice', handleNotice)
  window.addEventListener('carfly:flight-finished', handleFlightFinished)
  window.addEventListener('keydown', handleKeydown)
  animationFrameId = window.requestAnimationFrame(updateInterface)
})

onBeforeUnmount(() => {
  window.removeEventListener('carfly:notice', handleNotice)
  window.removeEventListener('carfly:flight-finished', handleFlightFinished)
  window.removeEventListener('keydown', handleKeydown)
  window.clearTimeout(noticeTimer)
  window.cancelAnimationFrame(animationFrameId)
})
</script>

<template>
  <main id="app" @click="releaseFocus">
    <canvas id="scene" ref="sceneCanvas" aria-hidden="true"></canvas>

    <FlightHud
      v-if="screen === 'flying' && telemetry"
      :telemetry="telemetry"
      :notice="notice"
      :muted="muted"
      :show-fps="showFps"
      @menu="openMenu"
      @toggle-sound="toggleSound"
    />
    <TouchControls v-if="screen === 'flying'" @input="handleTouchInput" />

    <section
      id="map-widget"
      aria-label="Minimap"
      :style="{ visibility: screen === 'flying' ? 'visible' : 'hidden' }"
    >
      <MiniMap
        :destination="destination"
        :car-state="carState"
        @destination-select="handleDestinationSelect"
      />
    </section>

    <FlightResult
      v-if="screen === 'landed' && result"
      :result="result"
      :previous-best="previousBest"
      @next="handleNext"
      @again="handleAgain"
      @menu="openMenu"
    />

    <Transition name="start-fade">
      <StartScreen
        v-if="screen === 'menu'"
        :locations="START_LOCATIONS"
        :initial-location-id="startLocation.id"
        :loading="cityLoading"
        :skip-title="skipTitle"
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
