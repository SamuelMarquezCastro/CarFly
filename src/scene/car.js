import * as THREE from 'three/webgpu'

export function createCar() {
  const car = new THREE.Group()
  // Eerst draaien (y), dan neus op/neer (x), dan kantelen (z)
  car.rotation.order = 'YXZ'

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.5, 2.4),
    new THREE.MeshStandardMaterial({ color: 0xef4444 }),
  )
  body.position.y = 0.5
  car.add(body)

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1, 0.45, 1.2),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb }),
  )
  cabin.position.set(0, 0.95, 0.15)
  car.add(cabin)

  const wings = new THREE.Mesh(
    new THREE.BoxGeometry(3, 0.08, 0.6),
    new THREE.MeshStandardMaterial({ color: 0x1f2937 }),
  )
  wings.position.set(0, 0.55, 0.2)
  car.add(wings)

  // Een cilinder staat rechtop; we draaien hem 90° zodat hij een wiel wordt
  const wheelGeometry = new THREE.CylinderGeometry(0.3, 0.3, 0.25, 24)
  wheelGeometry.rotateZ(Math.PI / 2)
  const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x111827 })

  for (const x of [-0.65, 0.65]) {
    for (const z of [-0.8, 0.8]) {
      const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial)
      wheel.position.set(x, 0.3, z)
      car.add(wheel)
    }
  }

  return car
}