// Houdt het spel vloeiend: we meten hoeveel beelden per seconde we halen en kiezen
// daarbij hoe scherp de stad en het beeld mogen zijn.

// errorTarget = hoeveel pixels een stuk stad "fout" mag zijn (lager = meer detail)
const LEVELS = [
  { errorTarget: 24, pixelRatio: 0.85 },
  { errorTarget: 20, pixelRatio: 1 },
  { errorTarget: 16, pixelRatio: 1.25 },
  { errorTarget: 12, pixelRatio: 1.5 },
]
const MEASURE_SECONDS = 2
const TOO_SLOW = 45
const FAST = 57
// Pas na enkele goede metingen omhoog, anders blijft het heen en weer springen
const GOOD_ROUNDS = 4

export function createQuality({ renderer, photoTiles }) {
  const isMobile = window.matchMedia('(pointer: coarse)').matches
  const top = isMobile ? 1 : LEVELS.length - 1
  let ceiling = top
  let level = isMobile ? 0 : 2
  let frames = 0
  let seconds = 0
  let goodRounds = 0
  let fps = 0

  function apply() {
    const { errorTarget, pixelRatio } = LEVELS[level]
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, pixelRatio))
    photoTiles?.setDetail(errorTarget)
  }
  apply()

  return {
    get fps() {
      return fps
    },
    // rawDelta = echte tijd sinds het vorige beeld, in seconden
    update(rawDelta, paused) {
      // Tabblad was verborgen of de stad laadt: dat is geen eerlijke meting
      if (paused || rawDelta > 0.5) {
        frames = 0
        seconds = 0
        return
      }
      frames += 1
      seconds += rawDelta
      if (seconds < MEASURE_SECONDS) return
      fps = Math.round(frames / seconds)
      frames = 0
      seconds = 0

      if (fps < TOO_SLOW && level > 0) {
        // Dit niveau was te zwaar, dus daar gaan we niet meer naartoe
        ceiling = level - 1
        level -= 1
        goodRounds = 0
        apply()
      } else if (fps >= FAST && level < ceiling) {
        goodRounds += 1
        if (goodRounds >= GOOD_ROUNDS) {
          level += 1
          goodRounds = 0
          apply()
        }
      } else {
        goodRounds = 0
      }
    },
  }
}
