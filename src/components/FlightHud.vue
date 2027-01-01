<script setup>
import { computed } from 'vue'

const props = defineProps({
  // Gegevens uit de 3D-scène, zie getTelemetry() in create-scene.js
  telemetry: { type: Object, required: true },
  // Korte melding: { id, text, tone } of null
  notice: { type: Object, default: null },
  muted: { type: Boolean, default: false },
  showFps: { type: Boolean, default: false },
})

defineEmits(['menu', 'toggle-sound'])

const TASKS = {
  deliver: 'Lever het pakket bij',
  pickup: 'Haal je vriend op bij',
  dropoff: 'Breng je vriend naar',
  visit: 'Vlieg naar',
}

const task = computed(() => TASKS[props.telemetry.stop?.kind] ?? 'Vrije vlucht')
const place = computed(() => props.telemetry.stop?.name ?? 'Kies een plek op de kaart')
const stopCount = computed(() => props.telemetry.mission?.stops.length ?? 0)

const distance = computed(() => {
  const meters = props.telemetry.distanceM
  if (meters === null) return ''
  if (meters < 30) return 'Land hier'
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`
})

const time = computed(() => {
  const seconds = Math.floor(props.telemetry.durationSec)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
})
</script>

<template>
  <section class="hud" aria-label="Vluchtgegevens">
    <div class="hud__route">
      <div class="hud__target">
        <p class="hud__task">
          {{ task }}
          <span v-if="stopCount > 1">(stop {{ telemetry.stopIndex + 1 }} van {{ stopCount }})</span>
        </p>
        <p class="hud__place">{{ place }}</p>
        <svg
          v-if="telemetry.stop"
          class="hud__arrow"
          viewBox="0 0 40 40"
          aria-hidden="true"
          :style="{ transform: `rotate(${telemetry.bearing}deg)` }"
        >
          <path d="M20 4v32M7 17 20 4l13 13" />
        </svg>
      </div>
      <dl v-if="telemetry.stop" class="hud__facts">
        <div>
          <dt class="hud__hidden">Afstand</dt>
          <dd>{{ distance }}</dd>
        </div>
        <div>
          <dt class="hud__hidden">Tijd</dt>
          <dd>{{ time }}</dd>
        </div>
        <div>
          <dt>Ringen</dt>
          <dd>{{ telemetry.ringsHit }}/{{ telemetry.ringsTotal }}</dd>
        </div>
      </dl>
      <div class="hud__buttons">
        <button type="button" @click="$emit('menu')">Menu</button>
        <button type="button" :aria-pressed="muted" @click="$emit('toggle-sound')">
          {{ muted ? 'Geluid aan' : 'Geluid uit' }}
        </button>
      </div>
    </div>

    <p class="hud__notice" role="status">
      <span v-if="notice" :key="notice.id" :class="`hud__message hud__message--${notice.tone}`">
        {{ notice.text }}
      </span>
    </p>

    <p v-if="telemetry.grounded && telemetry.durationSec < 12" class="hud__tip">
      <span class="hud__tip-keys">Geef gas met <kbd>W</kbd> en hou <kbd>Space</kbd> in om op te stijgen</span>
      <span class="hud__tip-touch">Hou de pijl omhoog in om op te stijgen</span>
    </p>

    <p v-if="showFps" class="hud__fps">
      {{ telemetry.fps }} FPS
      <template v-if="telemetry.city">
        <br />Stad {{ telemetry.city.progress }}% ({{ telemetry.city.megabytes }} MB)
        <br />Detail {{ telemetry.city.detail }}, geweigerd {{ telemetry.city.refused }},
        mislukt {{ telemetry.city.failed }}
      </template>
    </p>

    <dl class="hud__gauges">
      <div>
        <dd>{{ telemetry.speedKmh }}</dd>
        <dt>km/u</dt>
      </div>
      <div>
        <dd>{{ telemetry.altitudeM }}</dd>
        <dt>m hoog</dt>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.hud {
  position: absolute;
  inset: 0;
  color: #fff;
  pointer-events: none;
}

.hud p,
.hud dl,
.hud dd {
  margin: 0;
}

.hud__hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.hud__route {
  position: absolute;
  top: 1.5rem;
  left: 1.5rem;
  display: grid;
  gap: 4px;
  width: 24rem;
}

.hud__target {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  column-gap: 1rem;
  min-height: 5rem;
  padding: 0.8rem 1.1rem;
  background: var(--sign-yellow);
  color: #000;
}

.hud__task {
  font-size: 1rem;
  font-weight: 500;
}

.hud__place {
  grid-row: 2;
  font-size: 1.6rem;
  font-weight: 800;
  font-stretch: 92%;
  line-height: 1.1;
}

.hud__arrow {
  grid-row: 1 / 3;
  grid-column: 2;
  width: 2.9rem;
  fill: none;
  stroke: currentcolor;
  stroke-width: 6;
}

.hud__facts {
  display: grid;
  grid-template-columns: 1.2fr 0.8fr 1.3fr;
  background: #000;
  color: var(--sign-yellow);
  font-size: 1.25rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.hud__facts > div {
  display: flex;
  align-items: baseline;
  gap: 0.45rem;
  padding: 0.55rem 1.1rem;
}

.hud__facts dt {
  color: #fff;
  font-size: 1rem;
  font-weight: 500;
}

.hud__buttons {
  display: flex;
  gap: 4px;
}

.hud__buttons button {
  min-height: 2.5rem;
  padding: 0 1.1rem;
  border: 0;
  background: #000;
  color: #fff;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  pointer-events: auto;
}

.hud__buttons button:hover,
.hud__buttons button:focus-visible {
  outline: 0;
  background: #fff;
  color: #000;
}

.hud__notice {
  position: absolute;
  top: 22%;
  right: 1rem;
  left: 1rem;
  text-align: center;
}

.hud__message {
  display: inline-block;
  padding: 0.5rem 1.1rem;
  background: #000;
  font-size: 1.5rem;
  font-weight: 800;
  animation: notice 0.25s cubic-bezier(0.2, 0.9, 0.3, 1.3);
}

.hud__message--good {
  color: #5cf09d;
}

.hud__message--bad {
  background: #b00020;
}

@keyframes notice {
  from {
    transform: scale(0.7);
  }
}

.hud__tip {
  position: absolute;
  top: 31%;
  right: 1rem;
  left: 1rem;
  font-size: 1.25rem;
  font-weight: 650;
  text-align: center;
  text-shadow: 0 0 8px rgb(0 0 0 / 85%);
}

.hud__tip kbd {
  padding: 0.05rem 0.5rem;
  background: var(--sign-yellow);
  color: #000;
  font: inherit;
  font-weight: 800;
  text-shadow: none;
}

.hud__tip-touch {
  display: none;
}

.hud__fps {
  position: absolute;
  top: 1.5rem;
  right: 1.5rem;
  padding: 0.3rem 0.8rem;
  background: #000;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.hud__gauges {
  position: absolute;
  bottom: 2.6rem;
  left: 1.5rem;
  display: flex;
  gap: 4px;
}

.hud__gauges > div {
  width: 10rem;
  padding: 0.7rem 1.1rem 0.6rem;
  background: #000;
}

.hud__gauges dd {
  color: var(--sign-yellow);
  font-size: 3.4rem;
  font-weight: 850;
  font-stretch: 105%;
  font-variant-numeric: tabular-nums;
  line-height: 0.95;
  letter-spacing: -0.03em;
}

.hud__gauges dt {
  font-size: 1rem;
  font-weight: 500;
}

/* Gsm en tablet: compacter, met plaats voor de kaart rechtsboven en de stuurknoppen onderaan */
@media (pointer: coarse), (max-width: 640px) {
  .hud__route {
    top: 0.75rem;
    left: 0.75rem;
    width: min(20rem, calc(100% - 7.5rem - 2rem));
  }

  .hud__target {
    min-height: 0;
    padding: 0.55rem 0.7rem;
    column-gap: 0.5rem;
  }

  .hud__task {
    font-size: 0.85rem;
  }

  .hud__place {
    font-size: 1.15rem;
  }

  .hud__arrow {
    width: 1.9rem;
  }

  .hud__facts {
    grid-template-columns: auto auto 1fr;
    font-size: 0.95rem;
  }

  .hud__facts > div {
    gap: 0.25rem;
    padding: 0.4rem 0 0.4rem 0.7rem;
  }

  .hud__facts dt {
    display: none;
  }

  .hud__buttons button {
    padding: 0 0.8rem;
    font-size: 0.9rem;
  }

  .hud__tip {
    font-size: 1rem;
  }

  .hud__tip-keys {
    display: none;
  }

  .hud__tip-touch {
    display: inline;
  }

  .hud__message {
    font-size: 1.1rem;
  }

  .hud__gauges {
    right: 5.5rem;
    bottom: 2.4rem;
    left: 9rem;
    flex-direction: column;
    align-items: center;
  }

  .hud__gauges > div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    width: 6.6rem;
    padding: 0.3rem 0.6rem;
  }

  .hud__gauges dd {
    font-size: 1.5rem;
  }

  .hud__gauges dt {
    font-size: 0.85rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hud__message {
    animation: none;
  }
}
</style>
