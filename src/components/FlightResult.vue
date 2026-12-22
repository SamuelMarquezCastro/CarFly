<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  destination: {
    type: Object,
    default: null,
  },
})

const result = ref(null)

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60)
  const rest = Math.floor(seconds % 60)
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

function handleFlightFinished(event) {
  result.value = event.detail
}

onMounted(() => {
  window.addEventListener('carfly:flight-finished', handleFlightFinished)
})

onBeforeUnmount(() => {
  window.removeEventListener('carfly:flight-finished', handleFlightFinished)
})

watch(
  () => props.destination,
  () => {
    result.value = null
  },
)
</script>

<template>
  <section
    v-if="result"
    class="flight-result"
    aria-live="polite"
  >
    <span class="flight-result__label">Geland op je bestemming</span>
    <strong class="flight-result__score">
      Score {{ result.score.toLocaleString('nl-BE') }}
    </strong>
    <dl class="flight-result__stats">
      <div><dt>Tijd</dt><dd>{{ formatTime(result.durationSec) }}</dd></div>
      <div><dt>Topsnelheid</dt><dd>{{ result.topSpeedKmh }} km/u</dd></div>
      <div><dt>Afstand</dt><dd>{{ result.distanceM }} m</dd></div>
      <div><dt>Max. hoogte</dt><dd>{{ result.maxAltitudeM }} m</dd></div>
      <div>
        <dt>Landing</dt>
        <dd>{{ result.landingErrorM.toString().replace('.', ',') }} m naast doel</dd>
      </div>
    </dl>
    <p class="flight-result__hint">
      Kies een nieuwe bestemming op de kaart om opnieuw te vliegen.
    </p>
    <button type="button" class="flight-result__close" @click="result = null">
      Sluiten
    </button>
  </section>
</template>
