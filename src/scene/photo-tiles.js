import * as THREE from 'three/webgpu'
import { TilesRenderer } from '3d-tiles-renderer'
import { CesiumIonAuthPlugin } from '3d-tiles-renderer/core/plugins'
import {
  GLTFExtensionsPlugin,
  LoadRegionPlugin,
  ReorientationPlugin,
  SphereRegion,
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
      // We kiezen het detail zelf (zie quality.js)
      useRecommendedSettings: false,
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

  // Meer geheugen voor de stad: is dit vol, dan laden er geen scherpere stukken meer bij
  const isMobile = window.matchMedia('(pointer: coarse)').matches
  const GIGABYTE = 2 ** 30
  tiles.lruCache.minBytesSize = (isMobile ? 0.25 : 0.9) * GIGABYTE
  tiles.lruCache.maxBytesSize = (isMobile ? 0.35 : 1.2) * GIGABYTE

  // Normaal laadt de stad enkel waar je naartoe kijkt: draai je om, dan is alles plat.
  // Deze zone houdt de gebouwen rondom de auto altijd geladen, ook achter je.
  const zoneDetail = isMobile ? 10 : 5
  const zone = new SphereRegion({
    errorTarget: zoneDetail,
    sphere: new THREE.Sphere(new THREE.Vector3(), isMobile ? 250 : 550),
  })
  const zonePlugin = new LoadRegionPlugin()
  tiles.registerPlugin(zonePlugin)
  const zoneCenter = new THREE.Vector3()
  const toTiles = new THREE.Matrix4()

  function moveZone() {
    // Pas als de stad op haar plaats staat; anders zoeken we midden in de aardbol
    if (!isPlaced()) return
    toTiles.copy(tiles.group.matrixWorld).invert()
    zone.sphere.center.copy(zoneCenter).applyMatrix4(toTiles)
    if (!zonePlugin.hasRegion(zone)) zonePlugin.addRegion(zone)
  }

  // Gewenst detail (lager = scherper), en hoeveel we toegeven als het geheugen vol zit
  let wantedError = 16
  let relief = 0
  let healthTimer = 0
  let retryTimer = 0

  // Zit het geheugen vol, dan weigert de bibliotheek nieuwe stukken en blijven gebouwen
  // plat. Dan vragen we overal iets minder detail, zodat alles wel geladen raakt.
  function keepHealthy(delta) {
    healthTimer -= delta
    retryTimer -= delta
    if (healthTimer <= 0) {
      healthTimer = 1
      const { cachedBytes, maxBytesSize } = tiles.lruCache
      if (tiles.stats.refused > 0 || tiles.lruCache.isFull()) {
        relief = Math.min(24, relief + 3)
      } else if (relief > 0 && cachedBytes < maxBytesSize * 0.6) {
        relief -= 1
      }
      tiles.errorTarget = wantedError + relief
      zone.errorTarget = zoneDetail + relief / 2
    }
    // Mislukte downloads om de 10 seconden opnieuw proberen
    if (retryTimer <= 0) {
      retryTimer = 10
      if (tiles.stats.failed > 0) tiles.resetFailedTiles()
    }
  }

  // Scherpere gevels en straten als je er schuin naar kijkt
  tiles.addEventListener('load-model', ({ scene }) => {
    scene.traverse((part) => {
      if (part.material?.map) part.material.map.anisotropy = isMobile ? 4 : 12
    })
  })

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

    // Lager = meer detail, maar zwaarder
    setDetail(errorTarget) {
      wantedError = errorTarget
      tiles.errorTarget = wantedError + relief
    },

    // Midden van de laadzone: waar de auto is, of straks zal zijn
    setFocus(x, z) {
      zoneCenter.set(x, 0, z)
    },

    // Voor de technische info in de HUD (toets F)
    getStatus() {
      const { stats, lruCache } = tiles
      return {
        progress: Math.round(tiles.loadProgress * 100),
        megabytes: Math.round(lruCache.cachedBytes / 2 ** 20),
        detail: Math.round(tiles.errorTarget),
        refused: stats.refused,
        failed: stats.failed,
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
      tiles.setResolutionFromRenderer(camera, renderer)
      moveZone()
      keepHealthy(delta)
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