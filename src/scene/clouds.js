import * as THREE from 'three/webgpu'

const CLOUD_COUNT = 60
const AREA = 800
const WIND_SPEED = 2

export function createClouds() {
  const group = new THREE.Group()

  // Alle wolken delen één geometry en één material: zuinig voor de performance
  const geometry = new THREE.SphereGeometry(1, 12, 8)
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff })

  for (let i = 0; i < CLOUD_COUNT; i++) {
    const cloud = new THREE.Group()
    const puffCount = 4 + Math.floor(Math.random() * 4)

    for (let j = 0; j < puffCount; j++) {
      const puff = new THREE.Mesh(geometry, material)
      puff.position.set(
        (Math.random() - 0.5) * 8,
        Math.random() * 1.5,
        (Math.random() - 0.5) * 4,
      )
      puff.scale.setScalar(1.5 + Math.random() * 2)
      cloud.add(puff)
    }

    cloud.position.set(
      (Math.random() * 2 - 1) * AREA,
            150 + Math.random() * 100,
      (Math.random() * 2 - 1) * AREA,
    )
    group.add(cloud)
  }

  return {
    clouds: group,
    update(delta, center) {
      for (const cloud of group.children) {
        cloud.position.x += WIND_SPEED * delta

        // Te ver van de auto? Zet de wolk aan de andere kant terug,
        // zo lijkt de lucht oneindig zonder extra wolken te maken
        if (cloud.position.x - center.x > AREA) cloud.position.x -= AREA * 2
        if (cloud.position.x - center.x < -AREA) cloud.position.x += AREA * 2
        if (cloud.position.z - center.z > AREA) cloud.position.z -= AREA * 2
        if (cloud.position.z - center.z < -AREA) cloud.position.z += AREA * 2
      }
    },
  }
}