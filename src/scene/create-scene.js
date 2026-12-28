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
import { createMenuCamera } from './menu-camera.js'
import { createSpawner } from './spawn.js'
import { DEFAULT_START, findStartLocation } from '../start-locations.js'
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
  const controlsHint = createControlsHint(canvas.parentElement)
  // Pas tonen als het startscherm weg is
  controlsHint.hidden = true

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
  // true = bestemming gekozen, maar de auto staat nog niet klaar (stad laadt of menu open)
  let flightPending = false
  // Zolang het startscherm open is: geen besturing en filmische camera (menu-camera.js)
  let menuOpen = true
  let orbitAngle = 0
  const menuCamera = createMenuCamera({ camera, car, renderer })

  function setMenuOpen(open) {
    menuOpen = open
    controlsHint.hidden = open
    menuCamera.setOpen(open)
  }

  // Start de vlucht: tracker aan en ringen-parcours van de auto naar de bestemming
  function startFlight() {
    flightPending = false
    flightActive = true
    flightTracker.start(car)

    const start = geo.worldToLatLng(car.position.x, car.position.z)
    const target = geo.latLngToWorld(destinationLatLng.lat, destinationLatLng.lng)
    const distanceM = Math.hypot(
      car.position.x - target.x,
      car.position.z - target.z,
    )
    rings.build(start, destinationLatLng, distanceM)
  }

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
      // De vlucht start pas als de auto echt op zijn startplek staat (zie animatielus)
      flightPending = true
      flightActive = false
      flightTracker.stop()
      rings.clear()
    } else {
      flightPending = false
      flightTracker.stop()
      flightActive = false
      rings.clear()
    }
  }

  // Startlocatie: het startscherm roept spawnAt(locatie) op.
  // Bij het laden starten we op ?start=... uit de URL, of anders op de Grote Markt.
  const spawner = createSpawner({ car, photoTiles, geo })
  function spawnAt(location) {
    if (!spawner.spawnAt(location)) spawner.spawnAt(DEFAULT_START)
    // Al een bestemming? Dan start de vlucht opnieuw vanaf de nieuwe plek
    if (destinationLatLng) setDestination(destinationLatLng)
  }
  const startId = new URLSearchParams(window.location.search).get('start')
  spawnAt(findStartLocation(startId) ?? DEFAULT_START)

  const cameraGoal = new THREE.Vector3()
  const lookTarget = new THREE.Vector3()
  let lastTime = 0

  // Gewone vlucht: 12 achter en 5 boven de auto, en vloeiend daarheen schuiven
  function updateFollowCamera(delta) {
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
  }

  renderer.setAnimationLoop((time) => {
    // time is in milliseconden; max 0.1 s zodat er niks verspringt na een pauze
    const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.1) : 0
    lastTime = time

    spawner.update(delta)
    if (flightPending && !menuOpen && !spawner.isWaiting()) startFlight()
    if (!menuOpen) updateFlight(delta)
    car.userData.animate(delta)
    carShadow.update(car)

    if (spawner.isWaiting()) {
      // Stad laadt: van boven naar de startplek kijken. Enkel wat de camera ziet
      // wordt geladen, en we hebben de grond onder de auto nodig om te kunnen meten.
      orbitAngle += delta * 0.15
      camera.position.set(
        car.position.x + Math.sin(orbitAngle) * 60,
        60,
        car.position.z + Math.cos(orbitAngle) * 60,
      )
      camera.lookAt(car.position.x, 0, car.position.z)
    } else if (!menuCamera.update(delta)) {
      updateFollowCamera(delta)
    }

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

  return {
    scene,
    camera,
    renderer,
    car,
    geo,
    setDestination,
    spawnAt,
    setMenuOpen,
    setMenuShot: menuCamera.setShot,
    isLoading: spawner.isWaiting,
  }
}