import * as THREE from 'three/webgpu'
import { color } from 'three/tsl'
import { glowMrt } from './bloom.js'

// Ronde CARFLY-platformen boven de daken: daar land je bij elke bestemming.

export const PAD_RADIUS = 14
const DECK_THICKNESS = 1.4
// Zo ver boven het hoogste dak onder het platform
const ROOF_MARGIN = 6
const MIN_PAD_HEIGHT = 24
const COLUMN_LENGTH = 400

const YELLOW = '#ffc800'

function makeTexture(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 16
  const paint = () => {
    draw(context, width, height)
    texture.needsUpdate = true
  }
  paint()
  // Nog eens tekenen zodra ons lettertype geladen is
  document.fonts?.load("900 100px 'Archivo'").then(paint).catch(() => {})
  return texture
}

// Donker asfalt met fijne korrel, zodat het van dichtbij niet plat oogt
function paintSurface(context, width, height) {
  context.fillStyle = '#2b2e32'
  context.fillRect(0, 0, width, height)
  for (let i = 0; i < (width * height) / 90; i++) {
    const light = Math.random() > 0.5
    context.fillStyle = light ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.13)'
    context.fillRect(Math.random() * width, Math.random() * height, 2, 2)
  }
}

function setWideFont(context, size) {
  context.font = `900 ${size}px 'Archivo', sans-serif`
  if ('fontStretch' in context) context.fontStretch = 'expanded'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
}

function drawPad(context, size) {
  paintSurface(context, size, size)
  const meter = size / (PAD_RADIUS * 2)
  const middle = size / 2
  const ring = (radius, lineWidth, style) => {
    context.beginPath()
    context.arc(middle, middle, radius * meter, 0, Math.PI * 2)
    context.strokeStyle = style
    context.lineWidth = lineWidth * meter
    context.stroke()
  }
  ring(12.6, 0.5, YELLOW)
  ring(7.5, 0.3, '#f2f2ee')
  context.fillStyle = '#f2f2ee'
  setWideFont(context, 6 * meter)
  context.fillText('CF', middle, middle + 0.3 * meter)
}

const sideMaterial = new THREE.MeshStandardMaterial({
  color: 0xe6e8ea,
  roughness: 0.35,
  metalness: 0.2,
})
const columnMaterial = new THREE.MeshStandardMaterial({
  color: 0xb9bec4,
  roughness: 0.4,
  metalness: 0.5,
})

function createLightMaterial(hex) {
  const material = new THREE.MeshBasicNodeMaterial()
  material.colorNode = color(hex)
  material.mrtNode = glowMrt(1)
  return material
}

function createColumn(x, z, radius) {
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, COLUMN_LENGTH, 24),
    columnMaterial,
  )
  column.position.set(x, -DECK_THICKNESS - COLUMN_LENGTH / 2, z)
  return column
}

function createPad() {
  const group = new THREE.Group()
  const top = new THREE.MeshStandardMaterial({
    map: makeTexture(1024, 1024, drawPad),
    roughness: 0.8,
  })
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(PAD_RADIUS, PAD_RADIUS - 1.5, DECK_THICKNESS, 72),
    // Volgorde van een cilinder: zijkant, bovenkant, onderkant
    [sideMaterial, top, sideMaterial],
  )
  deck.position.y = -DECK_THICKNESS / 2
  group.add(deck)

  const light = new THREE.Mesh(
    new THREE.TorusGeometry(PAD_RADIUS + 0.05, 0.09, 8, 96),
    createLightMaterial(0xffc800),
  )
  light.rotation.x = Math.PI / 2
  light.position.y = -0.3
  group.add(light, createColumn(0, 0, 1.6))
  return group
}

// topAt(x, z) = hoogste punt van de stad op die plek, of null als het nog laadt
export function createPlatforms(topAt) {
  const group = new THREE.Group()
  // Twee platformen: eentje voor de volgende stop, en eentje waar je nog op staat
  const pads = [createPad(), createPad()].map((mesh) => ({ mesh, x: 0, z: 0 }))
  for (const pad of pads) pad.mesh.visible = false
  group.add(...pads.map((pad) => pad.mesh))
  let nextPad = pads[0]

  function onPad(pad, x, z) {
    return (
      pad.mesh.visible &&
      Math.hypot(x - pad.mesh.position.x, z - pad.mesh.position.z) < PAD_RADIUS
    )
  }

  function deckAt(x, z) {
    const pad = pads.find((item) => onPad(item, x, z))
    return pad ? pad.mesh.position.y : null
  }

  return {
    group,

    // Zet het landingsplatform voor de volgende stop klaar
    placePad(x, z, carPosition) {
      // Het platform waar de auto nu op staat blijven gebruiken we niet opnieuw
      nextPad = pads.find((pad) => !onPad(pad, carPosition.x, carPosition.z)) ?? pads[0]
      nextPad.mesh.visible = true
      nextPad.mesh.position.set(x, MIN_PAD_HEIGHT, z)
    },

    // Hoogte bijstellen terwijl de stad nog laadt. Geeft de hoogte van het dek terug.
    updatePad(x, z, measure) {
      const { position } = nextPad.mesh
      position.x = x
      position.z = z
      if (measure) {
        let top = topAt(x, z) ?? 0
        for (let i = 0; i < 8; i++) {
          const angle = (i / 8) * Math.PI * 2
          const reach = PAD_RADIUS - 1
          top = Math.max(
            top,
            topAt(x + Math.cos(angle) * reach, z + Math.sin(angle) * reach) ?? 0,
          )
        }
        position.y = Math.max(MIN_PAD_HEIGHT, top + ROOF_MARGIN)
      }
      return position.y
    },

    hidePads() {
      for (const pad of pads) pad.mesh.visible = false
    },

    deckAt,

    // true als (x, y, z) in de rand van een dek zit: daar bots je tegen
    blocks(x, y, z) {
      const top = deckAt(x, z)
      return top !== null && y < top - 0.3 && y > top - DECK_THICKNESS - 1
    },
  }
}
