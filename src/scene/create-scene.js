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
import { createMissionRunner, CRASH_PENALTY, RING_BONUS } from './mission-runner.js'
import { createPlatforms } from './platforms.js'
import { createThrusterFx } from './thruster-fx.js'
import { createQuality } from './quality.js'
import { createCollider } from './collider.js'
import { createCargo } from './cargo.js'
import { createFlightAudio } from './flight-audio.js'
import { createRings } from './rings.js'
import { createBloom } from './bloom.js'
import { createMenuCamera, FOLLOW_AIR, FOLLOW_GROUND } from './menu-camera.js'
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
  // Tone mapping zet het heldere HDR-licht om naar kleuren die een scherm kan tonen.
  // Neutral laat de foto's van de stad zoals ze zijn; ACES maakte ze donker en blauw.
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1

  createSky(scene)

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8e9399, 0.9))

  const sun = new THREE.DirectionalLight(0xffffff, 2)
  sun.position.set(30, 50, 20)
  scene.add(sun)

  const car = createCar()
  scene.add(car)
  const controlsHint = createControlsHint(canvas.parentElement)
  // Pas tonen als het startscherm weg is
  controlsHint.hidden = true

  const carShadow = createCarShadow()
  scene.add(carShadow.shadow)

  let photoTiles = null
  let buildings = null

  if (usePhotoTiles) {
    photoTiles = createPhotoTiles({
      token: tilesToken,
      camera,
      renderer,
      container: canvas.parentElement,
    })
    scene.add(photoTiles.group)
  } else {
    // Grijze grond als straten; groot genoeg zodat je niet van de rand kan vliegen
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(4000, 4000),
      new THREE.MeshStandardMaterial({ color: 0x8e9399 }),
    )
    ground.rotation.x = -Math.PI / 2
    scene.add(ground)

    buildings = createOsmBuildings(
      '/data/mechelen-buildings.geojson',
      canvas.parentElement,
    )
    scene.add(buildings.group)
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

  const cityTopAt = (x, z) =>
    photoTiles ? photoTiles.groundHeightAt(x, z) : buildings.heightAt(x, z)
  const platforms = createPlatforms(cityTopAt)
  scene.add(platforms.group)
  const collider = createCollider({ photoTiles, buildings, platforms })
  const thrusterFx = createThrusterFx(car)
  scene.add(thrusterFx.group)
  const quality = createQuality({ renderer, photoTiles })
  const beacon = createBeacon()
  scene.add(beacon.group)
  const rings = createRings(collider)
  scene.add(rings.group)
  const cargo = createCargo(car)
  scene.add(cargo.group)
  const audio = createFlightAudio()
  const runner = createMissionRunner()

  // Gloed op lichtzuil, ringen en motoren
  const bloom = createBloom(renderer, scene, camera)

  // menu = startscherm, flying = je bestuurt de auto, landed = resultaat in beeld
  let mode = 'menu'
  let orbitAngle = 0
  const menuCamera = createMenuCamera({ camera, car, renderer, collider })

  // Opdracht die begint zodra de auto klaarstaat (de stad moet geladen zijn)
  let pendingMission = null
  // Waar de opdracht begon, om opnieuw te proberen met R
  let missionStart = null
  let beaconHeight = 0
  let beaconTimer = 0

  // Korte melding in de HUD (bv. "Ring +500")
  function notify(text, tone = 'info') {
    window.dispatchEvent(new CustomEvent('carfly:notice', { detail: { text, tone } }))
  }

  const controls = createFlightControls(car, {
    collider,
    onRestart: () => restartMission(),
    onCrash() {
      audio.crash()
      if (!runner.stop) return
      runner.addCrash()
      notify(`Botsing −${CRASH_PENALTY}`, 'bad')
    },
    onTakeoff() {
      thrusterFx.takeoff()
      audio.takeoff()
    },
    onTouchdown(impact) {
      thrusterFx.touchdown(impact)
      audio.touchdown()
    },
    onRoll(direction) {
      thrusterFx.roll(direction)
      audio.takeoff()
    },
  })

  function setMode(nextMode) {
    if (nextMode === mode) return
    mode = nextMode
    controlsHint.hidden = mode !== 'flying'
    menuCamera.setOpen(mode !== 'flying')
  }

  // Volgende stuk van de route: lichtzuil, ringen en richttijd
  function startLeg() {
    const stop = runner.stop
    beacon.group.visible = Boolean(stop)
    beacon.setReached(false)
    beaconHeight = 0
    beaconTimer = 0
    rings.clear()
    if (!stop) return

    const start = geo.worldToLatLng(car.position.x, car.position.z)
    const target = geo.latLngToWorld(stop.lat, stop.lng)
    platforms.placePad(target.x, target.z, car.position)
    const distanceM = Math.hypot(car.position.x - target.x, car.position.z - target.z)
    runner.addLeg(distanceM, rings.build(start, stop, distanceM))
  }

  // Start een opdracht vanaf de plek waar de auto nu staat
  function startMission(mission) {
    pendingMission = mission
    setMode('flying')
    audio.start()
  }

  function beginPendingMission() {
    // Vertrekken vanaf de plek waar de auto nu staat
    controls.place(car.position, car.rotation.y)
    missionStart = {
      mission: pendingMission,
      position: car.position.clone(),
      rotationY: car.rotation.y,
    }
    runner.start(pendingMission, car)
    cargo.startMission(pendingMission)
    pendingMission = null
    startLeg()
  }

  // Zelfde opdracht opnieuw, vanaf het begin
  function restartMission() {
    if (!missionStart) return
    controls.place(missionStart.position, missionStart.rotationY)
    startMission(missionStart.mission)
  }

  function endMission() {
    pendingMission = null
    missionStart = null
    runner.clear()
    rings.clear()
    cargo.clear()
    beacon.group.visible = false
    platforms.hidePads()
  }

  function openMenu(location) {
    endMission()
    controls.stop()
    spawnAt(location)
    setMode('menu')
  }

  function updateMission(delta) {
    const stop = runner.stop
    if (!stop) {
      runner.update(delta, car, null)
      return
    }

    // Elke keer omrekenen: zo staat alles exact goed zodra de 3D-tiles geplaatst zijn
    const target = geo.latLngToWorld(stop.lat, stop.lng)

    // Het platform staat boven de daken. Zolang je ver weg bent meten we opnieuw,
    // want de stad laadt onderweg nog bij.
    beaconTimer -= delta
    const far = Math.hypot(car.position.x - target.x, car.position.z - target.z) > 60
    const measure = beaconTimer <= 0 && (far || beaconHeight === 0)
    if (measure) beaconTimer = 1
    beaconHeight = platforms.updatePad(target.x, target.z, measure)
    beacon.setDistance(
      Math.hypot(car.position.x - target.x, car.position.z - target.z),
    )
    beacon.group.position.set(target.x, beaconHeight, target.z)
    if (stop.kind === 'pickup') {
      cargo.placeWaitingFriend(
        target.x,
        collider.floorAt(target.x + 4, beaconHeight, target.z) ?? beaconHeight,
        target.z,
      )
    }

    const newRings = rings.update(delta, car, geo, true)
    if (newRings > 0) {
      runner.addRings(newRings)
      audio.ring()
      notify(`Ring +${newRings * RING_BONUS}`, 'good')
    }

    const event = runner.update(delta, car, target)
    if (event?.type === 'stop') {
      cargo.friendBoards()
      audio.stop()
      startLeg()
      notify(`Je vriend is aan boord. Volgende stop: ${runner.stop.name}`, 'good')
    } else if (event?.type === 'finished') {
      beacon.setReached(true)
      cargo.unload(event.result.type)
      audio.finish()
      setMode('landed')
      menuCamera.setShot('result')
      // De app (en straks de API) reageert hierop
      window.dispatchEvent(
        new CustomEvent('carfly:flight-finished', { detail: event.result }),
      )
    }
  }

  // Alles wat de HUD nodig heeft
  function getTelemetry() {
    const stop = runner.stop
    const telemetry = {
      speedKmh: Math.round(Math.abs(car.userData.speed ?? 0) * 3.6),
      fps: quality.fps,
      city: photoTiles?.getStatus() ?? null,
      grounded: controls.flight.grounded,
      altitudeM: Math.max(0, Math.round(car.position.y)),
      durationSec: runner.durationSec,
      ringsHit: runner.ringsHit,
      ringsTotal: runner.ringsTotal,
      mission: runner.mission,
      stopIndex: runner.stopIndex,
      stop,
      distanceM: null,
      // Richting naar de stop ten opzichte van de neus: 0 = recht vooruit, 90 = rechts
      bearing: 0,
    }
    if (stop) {
      const target = geo.latLngToWorld(stop.lat, stop.lng)
      const dx = target.x - car.position.x
      const dz = target.z - car.position.z
      telemetry.distanceM = Math.hypot(dx, dz)
      telemetry.bearing =
        (Math.atan2(dx, -dz) + car.rotation.y) * THREE.MathUtils.RAD2DEG
    }
    return telemetry
  }

  // Startlocatie: het startscherm roept spawnAt(locatie) op.
  // Bij het laden starten we op ?start=... uit de URL, of anders op de Grote Markt.
  const spawner = createSpawner({
    car,
    photoTiles,
    geo,
    findOpenDirection: (position) => collider.findOpenDirection(position),
  })
  function spawnAt(location) {
    if (!spawner.spawnAt(location)) spawner.spawnAt(DEFAULT_START)
    controls.place(car.position, car.rotation.y)
  }
  const startId = new URLSearchParams(window.location.search).get('start')
  spawnAt(findStartLocation(startId) ?? DEFAULT_START)

  const cameraGoal = new THREE.Vector3()
  const cameraOffset = new THREE.Vector3()
  const lastCarPosition = new THREE.Vector3()
  const lookTarget = new THREE.Vector3()
  let lastTime = 0

  // Laag achter de auto op straat, hoger in de lucht, en vloeiend daarheen schuiven
  function updateFollowCamera(delta) {
    const height = THREE.MathUtils.smoothstep(car.userData.altitude ?? 0, 0, 14)
    const radius = THREE.MathUtils.lerp(FOLLOW_GROUND.radius, FOLLOW_AIR.radius, height)
    cameraGoal.set(
      Math.sin(car.rotation.y) * radius,
      THREE.MathUtils.lerp(FOLLOW_GROUND.height, FOLLOW_AIR.height, height),
      Math.cos(car.rotation.y) * radius,
    )
    // We dempen de afstand tot de auto, niet de plek zelf: anders raakt de camera
    // bij hoge snelheid tientallen meters achterop
    cameraOffset.copy(camera.position).sub(lastCarPosition)
    cameraOffset.lerp(cameraGoal, 1 - Math.exp(-4 * delta))
    camera.position.copy(car.position).add(cameraOffset)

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

    // Korte schok na een botsing
    const shake = car.userData.shake ?? 0
    if (shake > 0.01) {
      camera.position.x += (Math.random() - 0.5) * shake * 0.7
      camera.position.y += (Math.random() - 0.5) * shake * 0.7
      car.userData.shake = THREE.MathUtils.damp(shake, 0, 6, delta)
    }
  }

  renderer.setAnimationLoop((time) => {
    // time is in milliseconden; max 0.1 s zodat er niks verspringt na een pauze
    const rawDelta = lastTime ? (time - lastTime) / 1000 : 0
    const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.1) : 0
    lastTime = time

    spawner.update(delta)
    if (mode === 'flying' && !spawner.isWaiting()) {
      if (pendingMission) beginPendingMission()
      controls.update(delta)
      updateMission(delta)
    } else if (mode === 'landed') {
      controls.settle(delta)
    }
    if (beacon.group.visible) beacon.update(delta)
    cargo.update(delta)
    const { flight } = controls
    audio.update(
      flight.speedRatio,
      mode === 'flying',
      flight.grounded ? flight.charge : 0.25 + Math.max(0, flight.climb) * 0.75,
    )
    quality.update(rawDelta, spawner.isWaiting())
    car.userData.animate(delta)
    carShadow.update(car)

    if (spawner.isWaiting()) {
      // Stad laadt: van boven naar de startplek kijken. Enkel wat de camera ziet
      // wordt geladen, en we hebben de grond onder de auto nodig om te kunnen meten.
      orbitAngle += delta * 0.15
      camera.position.set(
        car.position.x + Math.sin(orbitAngle) * 80,
        110,
        car.position.z + Math.cos(orbitAngle) * 80,
      )
      camera.lookAt(car.position.x, 0, car.position.z)
    } else if (!menuCamera.update(delta)) {
      updateFollowCamera(delta)
    }

    lastCarPosition.copy(car.position)
    thrusterFx.update(delta, camera, flight)
    if (photoTiles) {
      // 3 seconden vooruit kijken, zodat de stad klaar is voor je er bent
      const ahead = (car.userData.speed ?? 0) * 3
      photoTiles.setFocus(
        car.position.x - Math.sin(car.rotation.y) * ahead,
        car.position.z - Math.cos(car.rotation.y) * ahead,
      )
      photoTiles.update(delta)
    }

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
    spawnAt,
    startMission,
    restartMission,
    openMenu,
    getTelemetry,
    setTouchInput: controls.setTouch,
    setMuted: audio.setMuted,
    isMuted: audio.isMuted,
    setMenuShot: menuCamera.setShot,
    isLoading: spawner.isWaiting,
  }
}
