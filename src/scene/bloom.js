import * as THREE from 'three/webgpu'
import { float, mrt, output, pass, uniform } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'

// Gloed (bloom) enkel op onderdelen die wij aanduiden: lichtzuil, ringen, motoren.
// De stad en de lucht gloeien niet mee, anders wordt alles wazig.

// Zet dit op een materiaal om het te laten gloeien (1 = normaal, 2 = extra fel)
export function glowMrt(intensity = 1) {
  return mrt({ bloomIntensity: uniform(intensity) })
}

export function createBloom(renderer, scene, camera) {
  const scenePass = pass(scene, camera)
  // Elk materiaal schrijft 2 dingen weg: zijn kleur en hoeveel het mag gloeien (standaard 0)
  scenePass.setMRT(
    mrt({
      output,
      bloomIntensity: float(0),
    }),
  )

  const colorPass = scenePass.getTextureNode()
  const intensityPass = scenePass.getTextureNode('bloomIntensity')

  // bloom(kleur, sterkte, straal, drempel)
  const bloomPass = bloom(colorPass.mul(intensityPass), 1.2, 0.4, 0)

  const postProcessing = new THREE.PostProcessing(renderer)
  postProcessing.outputColorTransform = false
  // renderOutput() past de tone mapping en kleuren toe, net zoals zonder bloom
  postProcessing.outputNode = colorPass.add(bloomPass).renderOutput()

  return {
    // Sterkte aanpassen kan live, bv. bloom.strength.value = 0.8
    strength: bloomPass.strength,
    render() {
      postProcessing.render()
    },
  }
}
