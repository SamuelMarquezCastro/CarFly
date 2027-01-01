import * as THREE from 'three/webgpu'

// Wat ligt er onder de auto, en vliegen we tegen iets aan?
// Met 3D-tiles meten we met stralen (raycast) op de echte stad.
// Zonder tiles kijken we in de lijst met OpenStreetMap-gebouwen: dat is veel sneller.

// Zo hoog mag een rand zijn om er gewoon op te rijden (stoep, helling)
const STEP_HEIGHT = 2.5
// De straal vooruit vertrekt op deze hoogte van de auto
const BUMPER_HEIGHT = 1.2

export function createCollider({ photoTiles, buildings }) {
  const origin = new THREE.Vector3()
  const direction = new THREE.Vector3()
  const down = new THREE.Vector3(0, -1, 0)

  return {
    // Hoogte van de grond of het dak net onder de auto. null = (nog) niet gekend.
    floorAt(x, y, z) {
      if (photoTiles) {
        origin.set(x, y + STEP_HEIGHT, z)
        return photoTiles.raycast(origin, down, 3000)?.point.y ?? null
      }
      const roof = buildings.heightAt(x, z)
      return roof <= y + STEP_HEIGHT ? roof : 0
    },

    // Hoogste punt op deze plek (dak of grond), voor de lichtzuil en de ringen
    topAt(x, z) {
      if (photoTiles) return photoTiles.groundHeightAt(x, z)
      return buildings.heightAt(x, z)
    },

    // Hoe ver kan je vanaf deze plek kijken tot de eerste muur? Maximaal "distance" meter.
    freeDistance(x, y, z, dirX, dirZ, distance) {
      if (photoTiles) {
        origin.set(x, y, z)
        direction.set(dirX, 0, dirZ)
        return photoTiles.raycast(origin, direction, distance)?.distance ?? distance
      }
      for (let step = 1; step < distance; step += 0.5) {
        if (buildings.heightAt(x + dirX * step, z + dirZ * step) > y) return step
      }
      return distance
    },

    // true als er binnen "distance" meter een muur staat in richting (dirX, dirZ)
    hitsWall(position, dirX, dirZ, distance) {
      if (photoTiles) {
        origin.set(position.x, position.y + BUMPER_HEIGHT, position.z)
        direction.set(dirX, 0, dirZ)
        const hit = photoTiles.raycast(origin, direction, distance)
        if (!hit?.face) return false
        // Een helling is geen muur: de normaal van een muur wijst opzij, niet omhoog
        const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
        return Math.abs(normal.y) < 0.5
      }
      for (let step = 1; step < distance + 1; step++) {
        const reach = Math.min(step, distance)
        const roof = buildings.heightAt(
          position.x + dirX * reach,
          position.z + dirZ * reach,
        )
        if (roof > position.y + STEP_HEIGHT) return true
      }
      return false
    },
  }
}
