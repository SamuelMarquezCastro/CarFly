<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createLeafletMap } from '../leaflet-map.js'

const props = defineProps({
  destination: {
    type: Object,
    default: null,
  },
  carState: {
    type: Object,
    default: () => ({ position: null, heading: 0 }),
  },
})

const emit = defineEmits(['destination-select'])
const mapElement = ref(null)
const followingCar = ref(true)
let mapController = null

onMounted(() => {
  mapController = createLeafletMap(mapElement.value, {
    onDestinationSelect: (destination) => {
      emit('destination-select', destination)
    },
    onFollowChange: (following) => {
      followingCar.value = following
    },
  })

  mapController.setDestination(props.destination)
  if (props.carState.position) {
    mapController.setCarState(props.carState.position, props.carState.heading)
  }
})

onBeforeUnmount(() => {
  mapController = null
})

watch(
  () => props.destination,
  (destination) => {
    mapController?.setDestination(destination)
  },
)

watch(
  () => props.carState,
  (carState) => {
    if (mapController && carState.position) {
      mapController.setCarState(carState.position, carState.heading)
    }
  },
  { deep: true },
)

function followCar() {
  mapController?.setFollowingCar(true)
}
</script>

<template>
  <div>
    <div id="map" ref="mapElement"></div>
    <button
      id="follow-car"
      type="button"
      aria-controls="map"
      :hidden="followingCar"
      @click="followCar"
    >
      Volg auto
    </button>
  </div>
</template>
