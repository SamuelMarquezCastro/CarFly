// Geluid, volledig gemaakt met de Web Audio API (dus geen geluidsbestanden nodig):
// een elektrische motor die hoger zoemt als je sneller gaat, wind en korte signalen.

const STORAGE_KEY = 'carfly.muted'

function readMuted() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function createFlightAudio() {
  let context = null
  let master = null
  let engine = null
  let muted = readMuted()

  // Browsers laten pas geluid toe na een klik of toets, dus starten we bij het opstijgen
  function start() {
    if (context) {
      context.resume()
      return
    }
    const AudioContextClass = window.AudioContext ?? window.webkitAudioContext
    if (!AudioContextClass) return
    context = new AudioContextClass()
    master = context.createGain()
    master.gain.value = muted ? 0 : 0.5
    master.connect(context.destination)

    const engineGain = context.createGain()
    engineGain.gain.value = 0
    const engineFilter = context.createBiquadFilter()
    engineFilter.type = 'lowpass'
    engineFilter.frequency.value = 400
    engineFilter.connect(engineGain).connect(master)
    // Twee licht ontstemde tonen klinken voller dan één
    const oscillators = [1, 1.507].map((ratio) => {
      const oscillator = context.createOscillator()
      oscillator.type = 'sawtooth'
      oscillator.frequency.value = 55 * ratio
      oscillator.connect(engineFilter)
      oscillator.start()
      return { oscillator, ratio }
    })

    // Wind = ruis door een filter
    const noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
    const samples = noiseBuffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    const wind = context.createBufferSource()
    wind.buffer = noiseBuffer
    wind.loop = true
    const windFilter = context.createBiquadFilter()
    windFilter.type = 'bandpass'
    windFilter.frequency.value = 500
    const windGain = context.createGain()
    windGain.gain.value = 0
    wind.connect(windFilter).connect(windGain).connect(master)
    wind.start()

    // Sissend gas van de stuwraketten: dezelfde ruis, maar hoger
    const jetFilter = context.createBiquadFilter()
    jetFilter.type = 'highpass'
    jetFilter.frequency.value = 1400
    const jetGain = context.createGain()
    jetGain.gain.value = 0
    wind.connect(jetFilter).connect(jetGain).connect(master)

    engine = { jetGain, engineGain, engineFilter, oscillators, windGain, windFilter }
  }

  function tone(frequency, delay, length, volume = 0.25, type = 'sine') {
    if (!context) return
    const startTime = context.currentTime + delay
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = type
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0, startTime)
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + length)
    oscillator.connect(gain).connect(master)
    oscillator.start(startTime)
    oscillator.stop(startTime + length)
  }

  return {
    start,

    // speedRatio = 0 (stil) tot 1 (topsnelheid); running = false dempt de motor
    // jet = kracht van de stuwraketten, 0 tot 1
    update(speedRatio, running, jet = 0) {
      if (!engine) return
      const now = context.currentTime
      const level = running ? 1 : 0
      engine.engineGain.gain.setTargetAtTime(level * (0.05 + speedRatio * 0.07), now, 0.15)
      engine.engineFilter.frequency.setTargetAtTime(350 + speedRatio * 1300, now, 0.15)
      for (const { oscillator, ratio } of engine.oscillators) {
        oscillator.frequency.setTargetAtTime((55 + speedRatio * 130) * ratio, now, 0.12)
      }
      engine.windGain.gain.setTargetAtTime(level * speedRatio ** 2 * 0.3, now, 0.2)
      engine.jetGain.gain.setTargetAtTime(level * jet * 0.12, now, 0.06)
      engine.windFilter.frequency.setTargetAtTime(400 + speedRatio * 900, now, 0.2)
    },

    ring() {
      tone(880, 0, 0.25)
      tone(1320, 0.08, 0.4)
    },
    stop() {
      tone(523, 0, 0.3)
      tone(784, 0.12, 0.5)
    },
    takeoff() {
      if (!engine) return
      const now = context.currentTime
      engine.jetGain.gain.setValueAtTime(0.55, now)
      tone(48, 0, 0.9, 0.7, 'triangle')
      tone(95, 0, 0.5, 0.3, 'triangle')
    },
    touchdown() {
      tone(62, 0, 0.3, 0.5, 'triangle')
    },
    crash() {
      tone(70, 0, 0.4, 0.6, 'square')
      tone(45, 0.03, 0.5, 0.6, 'sawtooth')
    },
    finish() {
      ;[523, 659, 784, 1047].forEach((note, index) => tone(note, index * 0.12, 0.7))
    },

    isMuted: () => muted,
    setMuted(value) {
      muted = value
      master?.gain.setTargetAtTime(muted ? 0 : 0.5, context.currentTime, 0.05)
      try {
        localStorage.setItem(STORAGE_KEY, String(muted))
      } catch {
        // Opslag geblokkeerd: dan onthouden we het niet
      }
    },
  }
}
