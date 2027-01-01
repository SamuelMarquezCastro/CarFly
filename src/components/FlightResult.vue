<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({
  result: { type: Object, required: true },
  // Vorige beste score voor dit soort opdracht, of 0
  previousBest: { type: Number, default: 0 },
})

const emit = defineEmits(['next', 'again', 'menu'])

const TITLES = {
  package: 'Pakket geleverd',
  friend: 'Vriend afgezet',
  free: 'Geland',
}
const MEDALS = { goud: 'Goud', zilver: 'Zilver', brons: 'Brons' }

const root = ref(null)
const shownScore = ref(0)
const isRecord = computed(() => props.result.score > props.previousBest)
let frame = null

const number = (value) => value.toLocaleString('nl-BE')

const time = computed(() => {
  const seconds = Math.floor(props.result.durationSec)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
})

// Waar komen de punten vandaan? Zo weet je wat beter kan.
const lines = computed(() => {
  const { result } = props
  const list = [
    { label: 'Tijd', detail: time.value, points: result.timePoints },
    {
      label: 'Landing',
      detail: `${number(result.landingErrorM)} m van het midden`,
      points: result.precisionPoints,
    },
    {
      label: 'Ringen',
      detail: `${result.ringsHit} van ${result.ringsTotal}`,
      points: result.ringPoints,
    },
  ]
  if (result.crashes > 0) {
    list.push({ label: 'Botsingen', detail: String(result.crashes), points: -result.crashPoints })
  }
  return list
})

function countUp() {
  const start = performance.now()
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const duration = calm ? 0 : 1100
  const step = (now) => {
    const t = duration === 0 ? 1 : Math.min(1, Math.max(0, (now - start) / duration))
    shownScore.value = Math.round(props.result.score * (1 - (1 - t) ** 3))
    if (t < 1) frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}

function onKeydown(event) {
  if (event.code === 'KeyR') {
    emit('again')
    return
  }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  event.preventDefault()
  const buttons = [...root.value.querySelectorAll('button')]
  const step = event.key === 'ArrowDown' ? 1 : -1
  const index = buttons.indexOf(document.activeElement) + step
  buttons[(index + buttons.length) % buttons.length].focus()
}

onMounted(() => {
  countUp()
  window.addEventListener('keydown', onKeydown)
  root.value.querySelector('button').focus()
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <section ref="root" class="result" aria-labelledby="result-title">
    <h2 id="result-title" class="result__title">{{ TITLES[result.type] }}</h2>
    <p class="result__place">{{ result.destination.name }}</p>

    <div class="result__score">
      <output :aria-label="`Score ${number(result.score)}`">{{ number(shownScore) }}</output>
      <span v-if="result.medal" :class="`result__medal result__medal--${result.medal}`">
        {{ MEDALS[result.medal] }}
      </span>
    </div>
    <p class="result__best">
      {{ isRecord ? 'Nieuw persoonlijk record' : `Jouw record: ${number(previousBest)}` }}
    </p>

    <dl class="result__lines">
      <div v-for="line in lines" :key="line.label">
        <dt>{{ line.label }}</dt>
        <dd>{{ line.detail }}</dd>
        <dd class="result__points">{{ line.points > 0 ? '+' : '' }}{{ number(line.points) }}</dd>
      </div>
    </dl>
    <p class="result__extra">
      Topsnelheid {{ result.topSpeedKmh }} km/u, hoogste punt {{ result.maxAltitudeM }} m
    </p>

    <div class="result__actions">
      <button type="button" class="result__next" @click="$emit('next')">
        {{ result.type === 'free' ? 'Verder vliegen' : 'Volgende opdracht' }}
      </button>
      <button type="button" @click="$emit('again')">Opnieuw</button>
      <button type="button" @click="$emit('menu')">Menu</button>
    </div>
  </section>
</template>

<style scoped>
.result {
  --edge: clamp(1.25rem, 4vw, 4rem);

  position: absolute;
  bottom: var(--edge);
  left: var(--edge);
  z-index: 10;
  width: min(33rem, 100% - 2 * var(--edge));
  max-height: calc(100% - 2 * var(--edge));
  overflow: auto;
  color: #fff;
}

.result p,
.result h2,
.result dl,
.result dd {
  margin: 0;
}

.result__title {
  font-size: 1.25rem;
  font-weight: 600;
}

.result__place {
  font-size: clamp(1.8rem, 5vw, 2.6rem);
  font-weight: 850;
  font-stretch: 112%;
  line-height: 1.05;
  letter-spacing: -0.02em;
}

.result__score {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 1rem;
  padding: 0.7rem 1.25rem;
  background: var(--sign-yellow);
  color: #000;
}

.result__score output {
  font-size: clamp(3rem, 12vw, 4.8rem);
  font-weight: 900;
  font-stretch: 112%;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  letter-spacing: -0.04em;
}

.result__medal {
  display: grid;
  width: 5.2rem;
  height: 5.2rem;
  place-items: center;
  border: 4px solid #000;
  border-radius: 50%;
  font-weight: 800;
}

.result__medal--goud {
  background: #ffe48a;
}

.result__medal--zilver {
  background: #dfe5ea;
}

.result__medal--brons {
  background: #d8935a;
}

.result__best {
  padding: 0.6rem 1.25rem;
  background: #fff;
  color: #000;
  font-weight: 700;
}

.result__lines {
  padding: 0.5rem 1.25rem;
  background: #000;
}

.result__lines > div {
  display: grid;
  grid-template-columns: 6rem 1fr auto;
  padding: 0.4rem 0;
}

.result__points {
  color: var(--sign-yellow);
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}

.result__extra {
  padding: 0 1.25rem 0.9rem;
  background: #000;
}

.result__actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  margin-top: 0.5rem;
}

.result__actions button {
  min-height: 3.2rem;
  padding: 0 1.25rem;
  border: 0;
  background: #000;
  color: var(--sign-yellow);
  font: inherit;
  font-size: 1.3rem;
  font-weight: 750;
  text-align: left;
  cursor: pointer;
}

.result__actions .result__next {
  grid-column: 1 / -1;
  min-height: 4.4rem;
  font-size: clamp(1.5rem, 6vw, 2rem);
  font-weight: 900;
  font-stretch: 110%;
}

.result__actions button:hover,
.result__actions button:focus {
  outline: 0;
  background: var(--sign-yellow);
  color: #000;
}

@media (max-width: 640px) {
  .result {
    bottom: 2.6rem;
  }

  .result__medal {
    width: 4rem;
    height: 4rem;
  }
}
</style>
