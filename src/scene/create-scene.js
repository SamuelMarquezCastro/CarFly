import * as THREE from 'three/webgpu'
import './scene.css'
import { createCar } from './car.js'
import { createFlightControls } from './flight-controls.js'
import { createCarShadow } from './car-shadow.js'
import { createClouds } from './clouds.js'
import { createOsmBuildings } from './osm-buildings.js'

export function createScene(canvas) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x9fd3f5)
  // Verder kunnen kijken, want een stad is groot
  scene.fog = new THREE.Fog(0x9fd3f5, 150, 1200)

  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.5,
    3000,
  )
  camera.position.set(0, 8, 20)

  // WebGPURenderer gebruikt WebGPU als dat kan, anders valt hij terug op WebGL.
  // We kiezen hem nu al, omdat TSL-shaders (onze afspraak in AGENTS.md) hem nodig hebben.
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(window.innerWidth, window.innerHeight)

  // Grond groter gemaakt zodat je niet van de rand kan vliegen
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(2000, 2000),
    new THREE.MeshStandardMaterial({ color: 0x6fa86b }),
  )
  ground.rotation.x = -Math.PI / 2
  scene.add(ground)

  const grid = new THREE.GridHelper(2000, 400, 0x4f7d4c, 0x4f7d4c)
  grid.position.y = 0.01
  scene.add(grid)

  scene.add(new THREE.HemisphereLight(0xffffff, 0x6fa86b, 1.5))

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

  const buildings = createOsmBuildings(
    '/data/mechelen-buildings.geojson',
    canvas.parentElement,
  )
  scene.add(buildings)

  // Start boven de daken van de Grote Markt
  car.position.y = 40

  const cameraGoal = new THREE.Vector3()
  const lookTarget = new THREE.Vector3()
  let lastTime = 0

  renderer.setAnimationLoop((time) => {
    // time is in milliseconden; max 0.1 s zodat er niks verspringt na een pauze
    const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.1) : 0
    lastTime = time

    updateFlight(delta)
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

    renderer.render(scene, camera)
  })

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
  })

  return { scene, camera, renderer, car }
}