<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({
  locations: { type: Array, required: true },
  initialLocationId: { type: String, default: null },
  // true zolang de 3D-stad op de startplek nog laadt
  loading: { type: Boolean, default: false },
})

// preview = andere startplek, focus-row = andere rij (de camera volgt), start = opstijgen
const emit = defineEmits(['preview', 'focus-row', 'start'])

const FLIGHT_TYPES = [
  { id: 'package', name: 'Pakket leveren' },
  { id: 'friend', name: 'Vriend ophalen' },
  { id: 'free', name: 'Vrije vlucht' },
]
const ROW_ORDER = ['location', 'mission', 'pilot', 'launch']

function readStorage(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Opslag geblokkeerd (bv. privévenster): dan onthouden we het gewoon niet
  }
}

function indexOfId(list, id) {
  return Math.max(0, list.findIndex((item) => item.id === id))
}

const root = ref(null)
// title = titelscherm, setup = vlucht instellen
const stage = ref('title')
const activeRow = ref('title')
const nameError = ref(false)
const pilotName = ref(readStorage('carfly.pilot', ''))
const locationIndex = ref(indexOfId(props.locations, props.initialLocationId))
const missionIndex = ref(indexOfId(FLIGHT_TYPES, readStorage('carfly.flightType', 'package')))

const choices = computed(() => [
  { id: 'location', label: 'Vertrek', list: props.locations, index: locationIndex.value },
  { id: 'mission', label: 'Opdracht', list: FLIGHT_TYPES, index: missionIndex.value },
])

function focusRow(id) {
  root.value?.querySelector(`[data-row="${id}"]`)?.focus()
}

function onRowFocus(id) {
  activeRow.value = id
  emit('focus-row', id)
}

function change(choice, step) {
  const next = (choice.index + step + choice.list.length) % choice.list.length
  if (choice.id === 'location') {
    locationIndex.value = next
    emit('preview', props.locations[next])
  } else {
    missionIndex.value = next
  }
  focusRow(choice.id)
}

async function openSetup() {
  if (stage.value !== 'title') return
  stage.value = 'setup'
  await nextTick()
  // Naam al bekend? Dan meteen op Opstijgen, zodat Enter genoeg is
  focusRow(pilotName.value.trim().length >= 2 ? 'launch' : 'location')
}

function launch() {
  if (props.loading) return
  const pilot = pilotName.value.trim()
  if (pilot.length < 2) {
    nameError.value = true
    focusRow('pilot')
    return
  }
  const flightType = FLIGHT_TYPES[missionIndex.value].id
  writeStorage('carfly.pilot', pilot)
  writeStorage('carfly.flightType', flightType)
  emit('start', { pilot, flightType, location: props.locations[locationIndex.value] })
}

function onKeydown(event) {
  if (stage.value === 'title') {
    // Sneltoetsen van de browser en Tab gewoon laten werken
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'F5', 'F11', 'F12'].includes(event.key)) return
    event.preventDefault()
    openSetup()
    return
  }

  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const step = event.key === 'ArrowDown' ? 1 : -1
    const index = ROW_ORDER.indexOf(activeRow.value) + step
    focusRow(ROW_ORDER[(index + ROW_ORDER.length) % ROW_ORDER.length])
    return
  }

  const choice = choices.value.find((item) => item.id === activeRow.value)
  if (choice && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
    event.preventDefault()
    change(choice, event.key === 'ArrowRight' ? 1 : -1)
  } else if (event.key === 'Enter' && activeRow.value !== 'launch') {
    event.preventDefault()
    // Enter gaat naar de volgende rij, tot je bij Opstijgen bent
    focusRow(ROW_ORDER[ROW_ORDER.indexOf(activeRow.value) + 1])
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <section ref="root" class="start" :class="`start--${stage}`" @click="openSetup">
    <h1 class="start__mark">CARFLY</h1>

    <div v-if="stage === 'title'" class="start__intro">
      <p class="start__tagline">Dit is de toekomst.</p>
      <button type="button" class="start__press">
        <span class="start__keys-only">Druk op een toets</span>
        <span class="start__touch-only">Tik om te starten</span>
      </button>
    </div>

    <div v-else class="deck">
      <div
        v-for="choice in choices"
        :key="choice.id"
        class="sign"
        role="slider"
        tabindex="0"
        :data-row="choice.id"
        :aria-label="choice.label"
        aria-valuemin="1"
        :aria-valuemax="choice.list.length"
        :aria-valuenow="choice.index + 1"
        :aria-valuetext="choice.list[choice.index].name"
        @focus="onRowFocus(choice.id)"
      >
        <span class="sign__label">{{ choice.label }}</span>
        <span class="sign__value">{{ choice.list[choice.index].name }}</span>
        <button
          type="button"
          class="sign__step"
          tabindex="-1"
          :aria-label="`${choice.label}: vorige`"
          @click="change(choice, -1)"
        >
          <svg viewBox="0 0 12 20" aria-hidden="true"><path d="M10 2 2 10l8 8" /></svg>
        </button>
        <button
          type="button"
          class="sign__step"
          tabindex="-1"
          :aria-label="`${choice.label}: volgende`"
          @click="change(choice, 1)"
        >
          <svg viewBox="0 0 12 20" aria-hidden="true"><path d="m2 2 8 8-8 8" /></svg>
        </button>
      </div>

      <label class="sign">
        <span class="sign__label">Piloot</span>
        <input
          v-model="pilotName"
          class="sign__value sign__input"
          data-row="pilot"
          type="text"
          maxlength="16"
          autocomplete="nickname"
          spellcheck="false"
          placeholder="Jouw naam"
          :aria-invalid="nameError"
          aria-describedby="pilot-error"
          @input="nameError = false"
          @focus="onRowFocus('pilot')"
        />
      </label>
      <p id="pilot-error" class="deck__error" role="alert">
        <template v-if="nameError">Vul een naam in van minstens 2 tekens.</template>
      </p>

      <button
        type="button"
        class="sign sign--launch"
        data-row="launch"
        :aria-disabled="loading"
        @focus="onRowFocus('launch')"
        @click="launch"
      >
        {{ loading ? 'Stad laadt…' : 'Opstijgen' }}
      </button>

      <p class="deck__keys start__keys-only">
        <span><kbd>↑</kbd><kbd>↓</kbd> kiezen</span>
        <span><kbd>←</kbd><kbd>→</kbd> wijzigen</span>
        <span><kbd>Enter</kbd> bevestigen</span>
      </p>
    </div>
  </section>
</template>

<style scoped>
@font-face {
  font-family: 'Archivo';
  src: url('../assets/fonts/archivo.woff2') format('woff2');
  font-weight: 100 900;
  font-stretch: 62% 125%;
  font-display: block;
}

/* Kleuren en vormen van taxibaanborden: zwart op geel = hier ben je, geel op zwart = keuze */
.start {
  --sign-yellow: #ffc800;
  --edge: clamp(1.25rem, 4vw, 4rem);

  position: absolute;
  inset: 0;
  z-index: 10;
  overflow: hidden auto;
  color: #fff;
  font-family: 'Archivo', system-ui, sans-serif;
}

.start--title {
  cursor: pointer;
}

.start__mark {
  position: absolute;
  top: var(--edge);
  left: var(--edge);
  margin: 0;
  font-size: 1.9rem;
  font-weight: 900;
  font-stretch: 125%;
  line-height: 0.72;
  letter-spacing: -0.035em;
  transition: font-size 0.7s cubic-bezier(0.7, 0, 0.15, 1);
}

/* Titelscherm: de naam vult de volledige breedte */
.start--title .start__mark {
  margin-left: -0.05em;
  font-size: calc((100vw - 2 * var(--edge)) / 5);
}

.start__intro {
  position: absolute;
  right: var(--edge);
  bottom: var(--edge);
  left: var(--edge);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.start__tagline {
  margin: 0;
  font-size: clamp(1.25rem, 2.2vw, 2rem);
  font-weight: 600;
}

.start__press {
  padding: 0.7rem 1.1rem;
  border: 0;
  background: var(--sign-yellow);
  color: #000;
  font: inherit;
  font-size: 1.1rem;
  font-weight: 700;
  cursor: pointer;
}

.start__touch-only {
  display: none;
}

.deck {
  position: absolute;
  bottom: var(--edge);
  left: var(--edge);
  display: grid;
  gap: 4px;
  width: min(33rem, 100% - 2 * var(--edge));
}

.sign {
  display: grid;
  grid-template-columns: 6.2rem 1fr auto auto;
  align-items: center;
  min-height: 4rem;
  padding: 0 0.5rem 0 1.25rem;
  background: #000;
  color: var(--sign-yellow);
  cursor: pointer;
}

.sign__label {
  color: #fff;
  font-size: 1rem;
  font-weight: 500;
}

.sign__value {
  overflow: hidden;
  font-size: clamp(1.35rem, 5.5vw, 1.85rem);
  font-weight: 750;
  font-stretch: 88%;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sign__input {
  grid-column: 2 / -1;
  width: 100%;
  padding: 0;
  border: 0;
  outline: 0;
  background: none;
  color: inherit;
  font-family: inherit;
}

.sign__input::placeholder {
  color: currentcolor;
  opacity: 0.6;
}

.sign__step {
  display: grid;
  width: 2.75rem;
  height: 2.75rem;
  place-items: center;
  border: 0;
  background: none;
  color: inherit;
  cursor: pointer;
}

.sign__step svg {
  width: 0.75rem;
  fill: none;
  stroke: currentcolor;
  stroke-width: 3.5;
}

/* De actieve rij keert om, zoals een verlicht bord */
.sign:focus,
.sign:focus-within {
  outline: 0;
  background: var(--sign-yellow);
  color: #000;
}

.sign:focus .sign__label,
.sign:focus-within .sign__label {
  color: #000;
}

.sign--launch {
  display: block;
  width: 100%;
  min-height: 5.25rem;
  margin-top: 0.5rem;
  border: 0;
  font-family: inherit;
  font-size: 2.6rem;
  font-weight: 900;
  font-stretch: 118%;
  letter-spacing: -0.02em;
  text-align: left;
}

.sign--launch[aria-disabled='true'] {
  cursor: progress;
}

.deck__error {
  margin: 0;
  background: #fff;
  color: #b00020;
  font-weight: 650;
}

.deck__error:not(:empty) {
  padding: 0.5rem 1.25rem;
}

.deck__keys {
  display: flex;
  gap: 1.4rem;
  margin: 0.9rem 0 0;
  font-size: 0.95rem;
  text-shadow: 0 0 6px rgb(0 0 0 / 70%);
}

.deck__keys kbd {
  display: inline-block;
  min-width: 1.6em;
  margin-right: 0.25rem;
  padding: 0.1rem 0.35rem;
  background: #fff;
  color: #000;
  font: inherit;
  font-weight: 700;
  text-align: center;
  text-shadow: none;
}

@media (pointer: coarse), (max-width: 640px) {
  .start__keys-only {
    display: none;
  }

  .start__touch-only {
    display: inline;
  }
}

@media (max-width: 640px) {
  /* Plaats laten voor de verplichte bronvermelding onderaan */
  .start__intro,
  .deck {
    bottom: 2.6rem;
  }

  .start__intro {
    flex-direction: column;
    align-items: stretch;
  }

  .sign {
    grid-template-columns: 5.2rem 1fr auto auto;
    min-height: 3.5rem;
    padding-left: 1rem;
  }

  .sign--launch {
    min-height: 4.5rem;
    font-size: 2.1rem;
  }
}

/* Lage schermen (bv. gsm in landschap): gewoon onder elkaar, zodat je kan scrollen */
@media (max-height: 520px) {
  .deck {
    position: relative;
    bottom: auto;
    margin: calc(var(--edge) + 3rem) 0 var(--edge);
  }

  .sign {
    min-height: 3rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .start__mark {
    transition: none;
  }
}
</style>
