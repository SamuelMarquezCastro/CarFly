// Korte uitleg van de besturing onderaan het scherm.
// Verdwijnt zodra je begint te vliegen; met H toon je hem opnieuw.

const FLIGHT_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight',
])

export function createControlsHint(container) {
  const hint = document.createElement('aside')
  hint.className = 'controls-hint'
  hint.setAttribute('aria-label', 'Besturing')
  hint.innerHTML = `
    <span><kbd>W</kbd><kbd>S</kbd> snelheid</span>
    <span><kbd>A</kbd><kbd>D</kbd> draaien</span>
    <span><kbd>Space</kbd> stijgen</span>
    <span><kbd>Shift</kbd> dalen</span>
    <span><kbd>Q</kbd><kbd>E</kbd> rol</span>
    <span><kbd>R</kbd> opnieuw</span>
    <span><kbd>H</kbd> uitleg</span>
  `
  container.appendChild(hint)

  window.addEventListener('keydown', (event) => {
    // Typen in een invoerveld (bv. pilootnaam) telt niet
    if (event.target instanceof HTMLInputElement) return
    // Pijltjes in het startscherm tellen ook niet
    if (hint.hidden) return
    if (event.code === 'KeyH' && !event.repeat) {
      hint.classList.toggle('controls-hint--hidden')
    } else if (FLIGHT_KEYS.has(event.code)) {
      hint.classList.add('controls-hint--hidden')
    }
  })

  return hint
}
