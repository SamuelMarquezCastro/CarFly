<script setup>
defineProps({
  distance: {
    type: String,
    default: 'Kies een bestemming',
  },
})
</script>

<template>
  <section id="flight-hud" aria-label="Flight HUD">
    <span class="flight-hud__label">Afstand tot bestemming</span>
    <output id="flight-distance" aria-live="off">{{ distance }}</output>
  </section>
</template>
