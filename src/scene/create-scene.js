import * as THREE from 'three/webgpu'
import './scene.css'
import { createCar } from './car.js'
import { createFlightControls } from './flight-controls.js'
import { createCarShadow } from './car-shadow.js'
import { createClouds } from './clouds.js'
import { createOsmBuildings } from './osm-buildings.js'
import { createPhotoTiles } from './photo-tiles.js'

export function createScene(canvas) {
  // Met een Cesium ion-token: fotorealistisch. Zonder: OpenStreetMap-blokken.
  const tilesToken = import.meta.env.VITE_CESIUM_ION_TOKEN
  const usePhotoTiles = Boolean(tilesToken)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x9fd3f5)
  scene.fog = usePhotoTiles
    ? new THREE.Fog(0x9fd3f5, 400, 3000)
    : new THREE.Fog(0x9fd3f5, 150, 1200)

  const camera = new THREE.PerspectiveCamera(
    60,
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

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8e9399, 1.5))

  const sun = new THREE.DirectionalLight(0xffffff, 2)
  sun.position.set(30, 50, 20)
  scene.add(sun)

  const car = createCar()
  scene.add(car)
  const updateFlight = createFlightControls(car)

  const carShadow = createCarShadow()
  scene.add(carShadow.shadow)

  const clouds = createClouds()
  scene.add(clouds.clouds)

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
    clouds.update(delta, car.position)

    // Camera: 12 achter en 5 boven de auto, en vloeiend daarheen schuiven
    cameraGoal.set(
      Math.sin(car.rotation.y) * 12,
      5,
      Math.cos(car.rotation.y) * 12,
    )
    cameraGoal.add(car.position)
    camera.position.lerp(cameraGoal, 1 - Math.exp(-4 * delta))

    lookTarget.copy(car.position)
    lookTarget.y += 1
    camera.lookAt(lookTarget)

    photoTiles?.update(delta)

    renderer.render(scene, camera)
  })

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
  })

  return { scene, camera, renderer, car }
}