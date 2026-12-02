import * as THREE from 'three/webgpu'
import { TilesRenderer } from '3d-tiles-renderer'
import { CesiumIonAuthPlugin } from '3d-tiles-renderer/core/plugins'
import {
  GLTFExtensionsPlugin,
  ReorientationPlugin,
  TileCompressionPlugin,
  TilesFadePlugin,
} from '3d-tiles-renderer/plugins'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'

const MECHELEN = { lat: 51.0259, lon: 4.4776 }
// Hoogte van de grond boven de "wiskundige" aardbol (ellipsoïde), in meter.
// Zweeft de stad of zakt ze weg? Pas dit getal aan.
const GROUND_HEIGHT = 53
// Vast nummer van "Google Photorealistic 3D Tiles" bij Cesium ion
const GOOGLE_TILES_ASSET_ID = '2275207'

export function createPhotoTiles({ token, camera, renderer, container }) {
  const tiles = new TilesRenderer()

  tiles.registerPlugin(
    new CesiumIonAuthPlugin({
      apiToken: token,
      assetId: GOOGLE_TILES_ASSET_ID,
      autoRefreshToken: true,
    }),
  )

  // De 3D-modellen zijn gecomprimeerd met Draco; deze loader pakt ze uit
  const dracoLoader = new DRACOLoader()
  dracoLoader.setDecoderPath(
    'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
  )
  tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader }))
  tiles.registerPlugin(new TileCompressionPlugin())
  tiles.registerPlugin(new TilesFadePlugin())

  // De tiles liggen op een wereldbol. Dit draait de wereld zodat Mechelen
  // op (0, 0, 0) ligt en "boven" de y-as is, zoals in onze scène.
  tiles.registerPlugin(
    new ReorientationPlugin({
      lat: MECHELEN.lat * THREE.MathUtils.DEG2RAD,
      lon: MECHELEN.lon * THREE.MathUtils.DEG2RAD,
      height: GROUND_HEIGHT,
      up: '+y',
      recenter: true,
    }),
  )

  tiles.setCamera(camera)
  tiles.setResolutionFromRenderer(camera, renderer)

  tiles.addEventListener('load-error', (event) => {
    console.error('3D Tiles konden niet laden:', event.error)
  })

  // Google en Cesium verplichten een bronvermelding in beeld
  const attribution = document.createElement('div')
  attribution.className = 'map-attribution'
  attribution.textContent = 'Google · Cesium ion'
  container.append(attribution)
  let attributionTimer = 0

  return {
    group: tiles.group,
    update(delta) {
      camera.updateMatrixWorld()
      tiles.update()

      attributionTimer -= delta
      if (attributionTimer <= 0) {
        attributionTimer = 1
        const credits = tiles
          .getAttributions()
          .filter((item) => item.type === 'string')
          .map((item) => item.value)
        attribution.textContent = ['Google · Cesium ion', ...credits].join(' · ')
      }
    },
  }
}