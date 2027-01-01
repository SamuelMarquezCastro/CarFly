import * as THREE from 'three/webgpu'

// Wat je vervoert: een pakket onder de auto, of een vriend die op je staat te wachten.

function createCrate() {
  const crate = new THREE.Group()
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.7, 1.1),
    new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.85 }),
  )
  const tape = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 0.72, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xffc800, roughness: 0.6 }),
  )
  crate.add(box, tape)
  return crate
}

function createFriend() {
  const friend = new THREE.Group()
  const skin = new THREE.MeshStandardMaterial({ color: 0xc98f6b, roughness: 0.8 })
  const jacket = new THREE.MeshStandardMaterial({ color: 0xffc800, roughness: 0.7 })
  const trousers = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.9 })

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.45, 6, 16), jacket)
  body.position.y = 1.15
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 16), skin)
  head.position.y = 1.68
  friend.add(body, head)

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.62, 4, 10), trousers)
    leg.position.set(side * 0.12, 0.42, 0)
    friend.add(leg)
  }

  // Armen draaien rond de schouder, zodat de rechterarm kan zwaaien
  const arms = [-1, 1].map((side) => {
    const shoulder = new THREE.Group()
    shoulder.position.set(side * 0.3, 1.42, 0)
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.48, 4, 10), jacket)
    arm.position.y = -0.28
    shoulder.add(arm)
    friend.add(shoulder)
    return shoulder
  })
  friend.userData.wavingArm = arms[1]
  return friend
}

export function createCargo(car) {
  const group = new THREE.Group()
  const carried = createCrate()
  const delivered = createCrate()
  const friend = createFriend()
  carried.position.y = -0.25
  car.add(carried)
  group.add(delivered, friend)

  let carrying = false
  let friendPlace = null
  let elapsed = 0

  // Plek naast de auto, aan de kant van de bestuurder
  function besideCar(distance) {
    return {
      x: car.position.x + Math.cos(car.rotation.y) * distance,
      // De auto kan bij de landing nog net boven de grond hangen
      y: car.position.y - (car.userData.altitude ?? 0),
      z: car.position.z - Math.sin(car.rotation.y) * distance,
    }
  }

  function clear() {
    carrying = false
    friendPlace = null
    carried.visible = false
    delivered.visible = false
    friend.visible = false
  }
  clear()

  return {
    group,
    clear,

    startMission(mission) {
      clear()
      carrying = mission.type === 'package'
    },

    // Vriend staat in de lichtcirkel te wachten (positie komt elk frame binnen)
    placeWaitingFriend(x, y, z) {
      friendPlace = { x: x + 4, y, z }
      friend.visible = true
    },

    friendBoards() {
      friendPlace = null
      friend.visible = false
    },

    // Einde van de opdracht: het pakket of je vriend staat naast de auto
    unload(type) {
      if (type === 'package') {
        carrying = false
        const { x, y, z } = besideCar(2.2)
        delivered.position.set(x, y + 0.35, z)
        delivered.rotation.y = car.rotation.y + 0.3
        delivered.visible = true
      } else if (type === 'friend') {
        friendPlace = besideCar(2)
        friend.visible = true
      }
    },

    update(delta) {
      elapsed += delta
      // Op de grond zit het pakket in de auto, in de lucht hangt het eronder
      carried.visible = carrying && (car.userData.altitude ?? 0) > 1.2

      if (friendPlace) {
        friend.position.set(friendPlace.x, friendPlace.y, friendPlace.z)
        friend.rotation.y = Math.atan2(
          car.position.x - friendPlace.x,
          car.position.z - friendPlace.z,
        )
        friend.userData.wavingArm.rotation.z = 2.6 + Math.sin(elapsed * 7) * 0.35
      }
    },
  }
}
