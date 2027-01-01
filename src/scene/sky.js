import * as THREE from 'three/webgpu'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

// Realistische lucht: een HDRI is een 360°-foto van de hemel met extra lichtinformatie.
// We gebruiken hem als achtergrond rond de hele scène.
export function createSky(scene) {
  new HDRLoader().load(
    '/sky/sky.hdr',
    (texture) => {
      // Zegt tegen Three.js dat het een 360°-panorama is
      texture.mapping = THREE.EquirectangularReflectionMapping
      scene.background = texture
      // De lucht weerspiegelt ook in de lak en het glas van de auto
      scene.environment = texture
      scene.environmentIntensity = 0.75
      // Iets donkerder, zodat de lucht niet uitgebleekt is
      scene.backgroundIntensity = 0.9
      console.log('Lucht geladen')
    },
    undefined,
    (error) => {
      // Lukt het niet, dan blijft de effen blauwe lucht staan
      console.error('Lucht kon niet laden:', error)
    },
  )
}