<script setup>
import { onBeforeUnmount, ref } from 'vue'

// Besturing voor gsm en tablet: links een stuurknop, rechts stijgen en dalen
const emit = defineEmits(['input'])

const STICK_RADIUS = 46
const stick = ref({ x: 0, y: 0 })
let stickPointer = null

function moveStick(event) {
  if (event.pointerId !== stickPointer) return
  const box = event.currentTarget.getBoundingClientRect()
  let x = event.clientX - (box.left + box.width / 2)
  let y = event.clientY - (box.top + box.height / 2)
  const length = Math.hypot(x, y)
  if (length > STICK_RADIUS) {
    x *= STICK_RADIUS / length
    y *= STICK_RADIUS / length
  }
  stick.value = { x, y }
  // Kleine dode zone, zodat de auto niet wegdraait als je duim niet exact in het midden staat
  const axis = (value) => (Math.abs(value) < 0.18 ? 0 : value)
  emit('input', {
    turn: -axis(x / STICK_RADIUS),
    throttle: -axis(y / STICK_RADIUS),
  })
}

function grabStick(event) {
  stickPointer = event.pointerId
  event.currentTarget.setPointerCapture(event.pointerId)
  moveStick(event)
}

function releaseStick(event) {
  if (event.pointerId !== stickPointer) return
  stickPointer = null
  stick.value = { x: 0, y: 0 }
  emit('input', { turn: 0, throttle: 0 })
}

function climb(event, value) {
  event.currentTarget.setPointerCapture(event.pointerId)
  emit('input', { climb: value })
}

function stopClimb() {
  emit('input', { climb: 0 })
}

onBeforeUnmount(() => emit('input', { turn: 0, throttle: 0, climb: 0 }))
</script>

<template>
  <div class="touch" @contextmenu.prevent>
    <div
      class="touch__stick"
      @pointerdown="grabStick"
      @pointermove="moveStick"
      @pointerup="releaseStick"
      @pointercancel="releaseStick"
    >
      <span
        class="touch__knob"
        :style="{ transform: `translate(${stick.x}px, ${stick.y}px)` }"
      ></span>
    </div>
    <div class="touch__lift">
      <button
        type="button"
        aria-label="Stijgen"
        @pointerdown="climb($event, 1)"
        @pointerup="stopClimb"
        @pointercancel="stopClimb"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16 8-9 8 9" /></svg>
      </button>
      <button
        type="button"
        aria-label="Dalen"
        @pointerdown="climb($event, -1)"
        @pointerup="stopClimb"
        @pointercancel="stopClimb"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 8 8 9 8-9" /></svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.touch {
  display: none;
}

@media (pointer: coarse) {
  .touch {
    position: absolute;
    right: 1rem;
    bottom: 2.4rem;
    left: 1rem;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    pointer-events: none;
    user-select: none;
    -webkit-user-select: none;
  }
}

.touch__stick {
  display: grid;
  width: 8rem;
  height: 8rem;
  place-items: center;
  border: 4px solid #000;
  border-radius: 50%;
  background: rgb(0 0 0 / 35%);
  pointer-events: auto;
  touch-action: none;
}

.touch__knob {
  width: 3.5rem;
  height: 3.5rem;
  border-radius: 50%;
  background: var(--sign-yellow);
}

.touch__lift {
  display: grid;
  gap: 6px;
}

.touch__lift button {
  display: grid;
  width: 4.5rem;
  height: 4.5rem;
  place-items: center;
  border: 0;
  background: #000;
  color: var(--sign-yellow);
  pointer-events: auto;
  touch-action: none;
}

.touch__lift button:active {
  background: var(--sign-yellow);
  color: #000;
}

.touch__lift svg {
  width: 2.2rem;
  fill: none;
  stroke: currentcolor;
  stroke-width: 4;
}
</style>
