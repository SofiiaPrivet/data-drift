import * as THREE from 'three'
import scene from './scene.js'
import { MATERIAL_VARIANT, MEMBRANE, CLOSEUP } from './config.js'
import { shaftUniforms } from './currents.js'
import vertSrc from './shaders/organism.vert.glsl?raw'
import fragSrc from './shaders/organism.frag.glsl?raw'

// base radius of the membrane (the vertex shader only displaces outward from it)
export const MEMBRANE_RADIUS = 1

const geometry = new THREE.SphereGeometry(MEMBRANE_RADIUS, 512, 512)

// Stage 3 material variants — one shader, selected by the uMaterialVariant uniform
export const MATERIAL_VARIANTS = { original: 0, biological: 1, geological: 2, subsurface: 3, transition: 4, hybrid: 5, 'hybrid-vivid': 6 }

const uniforms = {
  time:        { value: 0 },
  pm25:        { value: 1 },
  pm10:        { value: 1 },
  no2:         { value: 0 },
  co:          { value: 0 },
  sensitivity: { value: 1 },
  uFade:       { value: 0 },
  uFlowA:      { value: new THREE.Vector3() },
  uFlowB:      { value: new THREE.Vector3() },

  uMaterialVariant: { value: MATERIAL_VARIANTS[MATERIAL_VARIANT] ?? MATERIAL_VARIANTS.geological },
  uLightTint:       { value: new THREE.Color(1, 1, 1) },  // scene light colour (CO → temperature), set each frame
  uCameraLocal:     { value: new THREE.Vector3() },      // camera in organism space, set each frame

  // Stage 3C membrane definition — amounts 0…1 from config.js MEMBRANE
  uViewerRelief:   { value: MEMBRANE.viewerRelief },
  uFoldContrast:   { value: MEMBRANE.foldContrast },
  uFoldCoolDepth:  { value: MEMBRANE.foldCoolDepth },
  uBroadStructure: { value: MEMBRANE.broadStructure },
  uDiffuseRelief:  { value: MEMBRANE.diffuseRelief },
  uWarmHighlight:  { value: MEMBRANE.warmHighlight },
  uShadowLift:     { value: MEMBRANE.shadowLift },
  uMembraneBody:   { value: MEMBRANE.membraneBody },

  // Stage 4 close-up experiments — amounts 0…1 from config.js CLOSEUP
  uFineDetail:      { value: CLOSEUP.fineDetail },
  uCloseDefinition: { value: CLOSEUP.closeDefinition },
  uRakingLight:     { value: CLOSEUP.rakingLight },

  // Stage 5 light currents (A) — owned and updated by currents.js
  ...shaftUniforms
}

// Updates any of the membrane definition amounts (same names as config.js
// MEMBRANE). Uniform changes only — nothing recompiles or resets.
function setMembrane(params) {
  for (const [name, value] of Object.entries(params)) {
    const key = 'u' + name[0].toUpperCase() + name.slice(1)
    if (key in uniforms) uniforms[key].value = value
  }
}

const material = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite:  true,
  side:        THREE.BackSide,
  depthTest:   true,
  uniforms,
  vertexShader:   vertSrc,
  fragmentShader: fragSrc
})

const mesh = new THREE.Mesh(geometry, material)
mesh.frustumCulled = false
scene.add(mesh)

// Switches the membrane material. Only a uniform changes: no recompilation,
// no scene rebuild, animation / adaptation / data state untouched.
function setMaterialVariant(name) {
  if (!(name in MATERIAL_VARIANTS)) {
    console.warn(`Unknown material variant "${name}" — use one of: ${Object.keys(MATERIAL_VARIANTS).join(', ')}`)
    return false
  }
  uniforms.uMaterialVariant.value = MATERIAL_VARIANTS[name]
  return true
}

export { mesh, uniforms, material, setMaterialVariant, setMembrane }
