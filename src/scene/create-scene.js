import * as THREE from 'three/webgpu'
import './scene.css'

export function createScene(canvas) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x9fd3f5)
  scene.fog = new THREE.Fog(0x9fd3f5, 40, 160)

  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    500,
  )
  camera.position.set(0, 8, 20)
  camera.lookAt(0, 0, 0)

  // WebGPURenderer gebruikt WebGPU als dat kan, anders valt hij terug op WebGL.
  // We kiezen hem nu al, omdat TSL-shaders (onze afspraak in AGENTS.md) hem nodig hebben.
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(window.innerWidth, window.innerHeight)

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.MeshStandardMaterial({ color: 0x6fa86b }),
  )
  ground.rotation.x = -Math.PI / 2
  scene.add(ground)

  const grid = new THREE.GridHelper(400, 80, 0x4f7d4c, 0x4f7d4c)
  grid.position.y = 0.01
  scene.add(grid)

  scene.add(new THREE.HemisphereLight(0xffffff, 0x6fa86b, 1.5))

  const sun = new THREE.DirectionalLight(0xffffff, 2)
  sun.position.set(30, 50, 20)
  scene.add(sun)

  renderer.setAnimationLoop(() => {
    renderer.render(scene, camera)
  })

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
  })

  return { scene, camera, renderer }
}