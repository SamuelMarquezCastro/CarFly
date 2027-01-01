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
  const reorientation = new ReorientationPlugin({
    lat: MECHELEN.lat * THREE.MathUtils.DEG2RAD,
    lon: MECHELEN.lon * THREE.MathUtils.DEG2RAD,
    height: GROUND_HEIGHT,
    up: '+y',
    recenter: true,
  })
  tiles.registerPlugin(reorientation)
  // Hoogte van de grond op de huidige oorsprong (verandert bij een nieuwe startplek)
  let originHeight = GROUND_HEIGHT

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

  // Hulpobjecten voor de omrekening (hergebruikt, zodat we niet elk frame nieuwe maken)
  const point = new THREE.Vector3()
  const inverse = new THREE.Matrix4()
  const cartographic = {}
  // Straal recht naar beneden om de grond (of een dak) te vinden
  const raycaster = new THREE.Raycaster()
  raycaster.firstHitOnly = true
  const down = new THREE.Vector3(0, -1, 0)
  const rayStart = new THREE.Vector3()

  // De ReorientationPlugin verplaatst de tiles pas als de eerste tiles geladen zijn.
  // Tot dan staat de groep nog op het nulpunt en is de omrekening nog niet juist.
  function isPlaced() {
    tiles.group.updateMatrixWorld()
    return !tiles.group.matrixWorld.equals(new THREE.Matrix4())
  }

  return {
    group: tiles.group,

    // 3D-positie -> lat/lng op de echte aardbol (WGS84) van de tiles
    worldToLatLng(x, z) {
      if (!isPlaced()) return null
      inverse.copy(tiles.group.matrixWorld).invert()
      point.set(x, 0, z).applyMatrix4(inverse)
      tiles.ellipsoid.getPositionToCartographic(point, cartographic)
      return {
        lat: cartographic.lat * THREE.MathUtils.RAD2DEG,
        lng: cartographic.lon * THREE.MathUtils.RAD2DEG,
      }
    },

    // lat/lng -> 3D-positie, op grondhoogte
    latLngToWorld(lat, lng) {
      if (!isPlaced()) return null
      tiles.ellipsoid.getCartographicToPosition(
        lat * THREE.MathUtils.DEG2RAD,
        lng * THREE.MathUtils.DEG2RAD,
        originHeight,
        point,
      )
      point.applyMatrix4(tiles.group.matrixWorld)
      return { x: point.x, z: point.z }
    },

    // Verplaatst de hele wereld zodat deze plek op (0, 0, 0) ligt.
    // height = hoogte boven de ellipsoïde; zonder height gebruiken we de standaard.
    setOrigin(lat, lng, height = GROUND_HEIGHT) {
      originHeight = height
      reorientation.lat = lat * THREE.MathUtils.DEG2RAD
      reorientation.lon = lng * THREE.MathUtils.DEG2RAD
      reorientation.height = height
      // Al tiles geladen? Dan meteen verplaatsen. Anders doet de plugin het zelf bij het laden.
      if (tiles.root) {
        reorientation.transformLatLonHeightToOrigin(
          reorientation.lat,
          reorientation.lon,
          height,
        )
      }
    },

    // Huidige grondhoogte van de oorsprong, om ze later bij te stellen
    getOriginHeight() {
      return originHeight
    },

    // true als alles wat de camera nu ziet volledig geladen is
    isLoaded() {
      return isPlaced() && tiles.loadProgress === 1
    },

    // Hoogte (y) van de grond of het dak onder punt (x, z), of null als er nog niks geladen is
    groundHeightAt(x, z) {
      if (!isPlaced()) return null
      raycaster.set(rayStart.set(x, 2000, z), down)
      const hits = raycaster.intersectObject(tiles.group, true)
      return hits.length > 0 ? hits[0].point.y : null
    },

    // Eerste punt van de stad dat een straal raakt (voor botsingen en de vloer)
    raycast(origin, direction, distance) {
      if (!isPlaced()) return null
      raycaster.set(origin, direction)
      raycaster.far = distance
      const hit = raycaster.intersectObject(tiles.group, true)[0] ?? null
      raycaster.far = Infinity
      return hit
    },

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