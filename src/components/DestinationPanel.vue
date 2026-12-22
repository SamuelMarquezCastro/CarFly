<script setup>
defineProps({
  destination: {
    type: Object,
    default: null,
  },
  errorMessage: {
    type: String,
    default: '',
  },
})

defineEmits(['clear'])
</script>

<template>
  <div>
    <div
      id="destination-error"
      class="destination-error"
      role="alert"
      :hidden="!errorMessage"
    >
      {{ errorMessage }}
    </div>
    <div
      id="destination-panel"
      class="destination-panel"
      :hidden="!destination"
    >
      <div class="destination-panel__details">
        <span class="destination-panel__title">Bestemming</span>
        <output id="destination-coordinates">
          <template v-if="destination">
            Lat {{ destination.lat.toFixed(6) }} · Lng {{ destination.lng.toFixed(6) }}
          </template>
        </output>
      </div>
      <button id="destination-clear" type="button" @click="$emit('clear')">
        Verwijderen
      </button>
    </div>
  </div>
</template>
