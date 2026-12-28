import * as THREE from 'three/webgpu'
import './scene.css'
import { createCar } from './car.js'
import { createFlightControls, MAX_SPEED } from './flight-controls.js'
import { createControlsHint } from './controls-hint.js'
import { createCarShadow } from './car-shadow.js'
import { createOsmBuildings } from './osm-buildings.js'
import { createPhotoTiles } from './photo-tiles.js'
import { createSky } from './sky.js'
import { createBeacon } from './beacon.js'
import { createFlightTracker } from './flight-tracker.js'
import { createRings, RING_BONUS } from './rings.js'
import { createBloom } from './bloom.js'
import { worldToLatLng, latLngToWorld } from '../geo.js'

// Kijkhoek van de camera: breder bij hoge snelheid, voor meer snelheidsgevoel
const BASE_FOV = 60
const MAX_EXTRA_FOV = 12

// Kleur van de horizon in de HDRI; de mist in de verte krijgt dezelfde kleur
const HAZE_COLOR = 0xd3e0ea

export function createScene(canvas) {
  // Met een Cesium ion-token: fotorealistisch. Zonder: OpenStreetMap-blokken.
  const tilesToken = import.meta.env.VITE_CESIUM_ION_TOKEN
  const usePhotoTiles = Boolean(tilesToken)

  const scene = new THREE.Scene()
  // Effen kleur tot de HDRI geladen is
  scene.background = new THREE.Color(HAZE_COLOR)
  scene.fog = usePhotoTiles
    ? new THREE.Fog(HAZE_COLOR, 600, 3500)
    : new THREE.Fog(HAZE_COLOR, 150, 1200)

  const camera = new THREE.PerspectiveCamera(
    BASE_FOV,
    window.innerWidth / window.innerHeight,
    0.5,
    5000,
  )
  camera.position.set(0, 8, 20)

  // WebGPURenderer gebruikt WebGPU als dat kan, anders valt hij terug op WebGL.
  // We kiezen hem nu al, omdat TSL-shaders (onze afspraak in AGENTS.md) hem nodig hebben.
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(window.innerWidth, window.innerHeight)
  // Tone mapping zet het heldere HDR-licht om naar kleuren die een scherm kan tonen
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1

  createSky(scene)

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8e9399, 1.5))

  const sun = new THREE.DirectionalLight(0xffffff, 2)
  sun.position.set(30, 50, 20)
  scene.add(sun)

  const car = createCar()
  scene.add(car)
  const updateFlight = createFlightControls(car)
  createControlsHint(canvas.parentElement)

  const carShadow = createCarShadow()
  scene.add(carShadow.shadow)

  let photoTiles = null

  if (usePhotoTiles) {
    photoTiles = createPhotoTiles({
      token: tilesToken,
      camera,
      renderer,
      container: canvas.parentElement,
    })
    scene.add(photoTiles.group)

    // De nepschaduw ligt op y = 0 en klopt niet met echte gebouwen
    carShadow.shadow.visible = false
    // Start ruim boven de daken
    car.position.y = 80
  } else {
    // Grijze grond als straten; groot genoeg zodat je niet van de rand kan vliegen
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(2000, 2000),
      new THREE.MeshStandardMaterial({ color: 0x8e9399 }),
    )
    ground.rotation.x = -Math.PI / 2
    scene.add(ground)

    const buildings = createOsmBuildings(
      '/data/mechelen-buildings.geojson',
      canvas.parentElement,
    )
    scene.add(buildings)

    // Start boven de daken van de Grote Markt
    car.position.y = 40
  }

  // Omrekening 3D <-> kaart voor de minimap.
  // Met 3D-tiles: de exacte aardbol van de tiles. Zonder: de benadering uit geo.js.
  const geo = {
    worldToLatLng(x, z) {
      return photoTiles?.worldToLatLng(x, z) ?? worldToLatLng(x, z)
    },
    latLngToWorld(lat, lng) {
      return photoTiles?.latLngToWorld(lat, lng) ?? latLngToWorld(lat, lng)
    },
  }

  // Waypoint in 3D, vluchtgegevens en scorescherm
  const beacon = createBeacon()
  scene.add(beacon.group)
  const flightTracker = createFlightTracker()
  let destinationLatLng = null
  // true zolang je onderweg bent; na de landing tellen ringen niet meer
  let flightActive = false

  // Ringen-parcours tussen start en bestemming
  const rings = createRings(canvas.parentElement)
  scene.add(rings.group)

  // Gloed op lichtzuil, ringen en motoren
  const bloom = createBloom(renderer, scene, camera)

  // Wordt opgeroepen vanuit main.js als je op de minimap een bestemming kiest
  function setDestination(latLng) {
    destinationLatLng = latLng
    beacon.group.visible = Boolean(latLng)
    beacon.setReached(false)

    if (latLng) {
      flightTracker.start(car)
      flightActive = true

      // Parcours van de huidige positie van de auto naar de bestemming
      const start = geo.worldToLatLng(car.position.x, car.position.z)
      const target = geo.latLngToWorld(latLng.lat, latLng.lng)
      const distanceM = Math.hypot(
        car.position.x - target.x,
        car.position.z - target.z,
      )
      rings.build(start, latLng, distanceM)
    } else {
      flightTracker.stop()
      flightActive = false
      rings.clear()
    }
  }

  const cameraGoal = new THREE.Vector3()
  const lookTarget = new THREE.Vector3()
  let lastTime = 0

  renderer.setAnimationLoop((time) => {
    // time is in milliseconden; max 0.1 s zodat er niks verspringt na een pauze
    const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.1) : 0
    lastTime = time

    updateFlight(delta)
    car.userData.animate(delta)
    carShadow.update(car)

    // Camera: 12 achter en 5 boven de auto, en vloeiend daarheen schuiven
    cameraGoal.set(
      Math.sin(car.rotation.y) * 12,
      5,
      Math.cos(car.rotation.y) * 12,
    )
    cameraGoal.add(car.position)
    camera.position.lerp(cameraGoal, 1 - Math.exp(-4 * delta))

    // Hoe sneller vooruit, hoe breder de kijkhoek (0 = stil, 1 = topsnelheid)
    const speedRatio = Math.max(0, car.userData.speed ?? 0) / MAX_SPEED
    const targetFov = BASE_FOV + MAX_EXTRA_FOV * speedRatio
    if (Math.abs(camera.fov - targetFov) > 0.01) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 3, delta)
      camera.updateProjectionMatrix()
    }

    lookTarget.copy(car.position)
    lookTarget.y += 1
    camera.lookAt(lookTarget)

    if (destinationLatLng) {
      // Elke keer omrekenen: zo staat de zuil exact goed zodra de 3D-tiles geplaatst zijn
      const target = geo.latLngToWorld(destinationLatLng.lat, destinationLatLng.lng)
      beacon.group.position.set(target.x, 0, target.z)
      beacon.update(delta)
      rings.update(delta, car, geo, flightActive)

      const result = flightTracker.update(delta, car, target)
      if (result) {
        flightActive = false
        beacon.setReached(true)

        // Bonus voor elke ring waar je door gevlogen bent
        const { ringsHit, ringsTotal } = rings.getStats()
        result.ringsHit = ringsHit
        result.ringsTotal = ringsTotal
        result.score += ringsHit * RING_BONUS

        // Andere delen van de app (straks de API) kunnen hierop reageren
        window.dispatchEvent(
          new CustomEvent('carfly:flight-finished', {
            detail: { ...result, destination: destinationLatLng },
          }),
        )
      }
    }

    photoTiles?.update(delta)

    bloom.render()
  })

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
  })

  return { scene, camera, renderer, car, geo, setDestination }
}