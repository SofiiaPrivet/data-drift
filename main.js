import * as THREE from 'three'
import scene from './src/scene.js'
import renderer from './src/renderer.js'
import { camera, applyKeyRotation, updateControls, updateApproach } from './src/camera.js'
import { innerLight } from './src/lights.js'
import { mesh as organism, uniforms, material, setMaterialVariant, setMembrane, MEMBRANE_RADIUS } from './src/organism.js'
import { particles, update as updateParticles } from './src/particles.js'
import { startPolling, stepAirData, getAirData, getRawAirData } from './src/data/airData.js'
import { update as updateAdaptation, getSensitivity } from './src/data/adaptation.js'
import { TIMING, MEMBRANE_PRESETS, CLOSEUP_PRESETS, CURRENTS_PRESETS } from './src/config.js'
import { updateCurrents, setCurrents, currentsState, shaftDensityAt } from './src/currents.js'
import { initUI, updateUI } from './src/ui.js'
import { initHotspots, updateHotspots } from './src/hotspots.js'

startPolling()
initUI()
// initUI()        // TEMP hidden
// initHotspots(camera, renderer.domElement)  // TEMP hidden
particles.visible = true

// Stage 3 material review — dev server only. ?material=<name> picks the starting
// variant; keys 1 / 2 / 3 / 4 switch biological / geological / subsurface /
// transition live and 0 shows the original. Only a uniform changes, so nothing resets.
if (import.meta.env.DEV) {
  const fromUrl = new URLSearchParams(location.search).get('material')
  if (fromUrl) setMaterialVariant(fromUrl)
  const keyMap = { 0: 'original', 1: 'biological', 2: 'geological', 3: 'subsurface', 4: 'transition', 5: 'hybrid', 6: 'hybrid-vivid' }
  window.addEventListener('keydown', e => {
    if (keyMap[e.key] && setMaterialVariant(keyMap[e.key])) console.info('Material:', keyMap[e.key])
  })

  // Stage 3C membrane presets: ?membrane=A|B|C, or keys A / B / C
  const preset = (new URLSearchParams(location.search).get('membrane') || '').toUpperCase()
  if (MEMBRANE_PRESETS[preset]) setMembrane(MEMBRANE_PRESETS[preset])
  window.addEventListener('keydown', e => {
    const k = e.key.toUpperCase()
    if (MEMBRANE_PRESETS[k]) { setMembrane(MEMBRANE_PRESETS[k]); console.info('Membrane preset:', k) }
  })

  // Stage 4 close-up experiments: ?closeup=X1|X2|X3|ALL
  const closeup = (new URLSearchParams(location.search).get('closeup') || '').toUpperCase()
  if (CLOSEUP_PRESETS[closeup]) setMembrane(CLOSEUP_PRESETS[closeup])

  // Stage 5 light paths & particle currents: ?currents=A|B|C|ALL
  const currents = (new URLSearchParams(location.search).get('currents') || '').toUpperCase()
  if (CURRENTS_PRESETS[currents]) setCurrents(CURRENTS_PRESETS[currents])
}

// ── TIME ────────────────────────────────────────────────────────────────────
// Everything advances by real elapsed time, never by frame count.
//   • Render time — continuous, advanced by each frame's dt: noise flow,
//     breathing, particles, camera motion.
//   • Simulation time — fixed steps of SIM_STEP: the stateful systems (data
//     smoothing, adaptation memory), so their results are identical at 30,
//     60 or 120 fps.
// The old per-frame constants were tuned at 60 fps; REF_FPS converts them,
// so the piece looks the same as it did on a 60 Hz display.
const REF_FPS  = TIMING.referenceFps
const SIM_STEP = 1 / TIMING.simHz

const TIME_RATE     = 0.005  * REF_FPS  // animation-time units per second (was +0.005 per frame)
const ORGANISM_SPIN = 0.0001 * REF_FPS  // rad per second (was +0.0001 per frame)
const CAMERA_PULSE  = 0.04              // camera radius offset per unit of breath pulse

let time        = 0.5          // animation time — drives shaders, flow and particles
let renderTime  = 0            // real seconds since the first frame (long gaps capped)
let simSteps    = 0            // fixed simulation steps taken
let accumulator = 0            // real time not yet consumed by simulation steps
let lastNow     = null
let breathPhase = time * 3.0   // integrated phase of the JS breath

const camBase = new THREE.Vector3()

const coldColor = new THREE.Color(0.6, 0.7, 1.0)
const warmColor = new THREE.Color(1.0, 0.85, 0.7)

const ramp = (t, start, length) => Math.min(Math.max((t - start) / length, 0), 1)

function animate(now) {
  requestAnimationFrame(animate)

  // real frame delta; a hidden tab or a stall is capped so nothing jumps ahead
  const dt = lastNow === null
    ? 0
    : Math.min(Math.max((now - lastNow) / 1000, 0), TIMING.maxFrameDt)
  lastNow = now
  const frames = dt * REF_FPS   // this frame's length in 60 fps frames

  // ── SIMULATION — fixed steps: data smoothing + adaptation memory ─────────
  accumulator += dt
  while (accumulator >= SIM_STEP - 1e-9) {
    accumulator -= SIM_STEP
    stepAirData(SIM_STEP)
    updateAdaptation(getRawAirData(), SIM_STEP)
    simSteps++
  }

  // stage3 (60–120 s) delays the perceptual effect of adaptation; it is read
  // on simulation time so the sensitivity curve matches at every frame rate
  const simTime     = simSteps * SIM_STEP
  const sensitivity = getSensitivity(ramp(simTime, 60, 60))

  // ── RENDER TIME — continuous ─────────────────────────────────────────────
  renderTime += dt
  time       += dt * TIME_RATE

  // Flow axes — computed once in JS, shared by both shaders as uniforms
  const fa = time * 0.05
  const fb = time * 0.031
  uniforms.uFlowA.value.set(
    Math.cos(fa)*0.8+0.2, Math.sin(fa*0.6)*0.8+0.2, Math.sin(fa*0.4+1.0)*0.8+0.2
  ).normalize()
  uniforms.uFlowB.value.set(
    Math.cos(fb*0.7+2.0)*0.8+0.2, Math.sin(fb*0.5+1.0)*0.8+0.2, Math.cos(fb*0.6+3.0)*0.8+0.2
  ).normalize()

  const slowTime = time * 0.01

  // experience stages in real seconds (0–30 s, 30–60 s; stage3 above)
  const stage1 = ramp(renderTime, 0, 30)
  const stage2 = ramp(renderTime, 30, 30)

  // smoothed air data — new readings glide in rather than jump
  const airData = getAirData()
  const { pm25, pm10, no2, co } = airData

  // NO2 → breathing suppression
  const tension              = pm10
  const breathingSuppression = 1.0 - no2 * 0.7

  // The phase is integrated rather than computed as time × frequency, so when
  // PM10 changes the breathing rate it speeds up or slows down smoothly
  // instead of jumping to a different point in the cycle.
  breathPhase = (breathPhase + (3.0 + tension * 0.3) * TIME_RATE * dt) % (Math.PI * 2)

  const breathAmp =
    (0.04 + tension * 0.06) *
    sensitivity *
    breathingSuppression *
    (0.6 + stage1 * 0.4)

  const breath = 1 + Math.sin(breathPhase) * breathAmp

  organism.scale.set(breath, breath, breath)

  // The shader only displaces the membrane outward, so at the low point of this
  // breathing scale the base sphere is the closest it can come to the centre.
  // The camera's approach limit is measured from this guaranteed bound.
  const membraneInner = MEMBRANE_RADIUS * (1 - breathAmp)

  const pulse = Math.sign(breath - 1.0) * Math.pow(Math.abs(breath - 1.0), 1.3)

  // CO → fog density
  scene.fog.near = (1.0 + co * 0.3) - pulse * 0.6
  scene.fog.far  = (4 - co * 2.0)   + pulse * 1.0

  // CO → light temperature
  innerLight.color.lerpColors(warmColor, coldColor, co * stage2)
  innerLight.intensity = 2.0 + no2 * 2.0 + pulse * 0.3
  // the Stage 3 materials take their key-light colour from this scene light
  uniforms.uLightTint.value.copy(innerLight.color)

  // flip membrane side when camera exits sphere
  material.side = camera.position.length() < 1.0 ? THREE.BackSide : THREE.FrontSide

  // Stage 5: light currents / filaments follow the shared flow field (real seconds)
  updateCurrents(renderTime, time, innerLight.color)
  updateParticles({
    pm25, pm10, co, breath, slowTime, time, frames, dt, sensitivity,
    tSec:   renderTime,
    flow:   currentsState.flowField,
    reveal: currentsState.lightCurrents > 0 ? shaftDensityAt : null,
  })

  applyKeyRotation(dt)
  updateUI({ pm25, pm10, no2, co }, sensitivity)

  const ft = ramp(renderTime, 0.5, 1.0)
  uniforms.uFade.value       = ft * ft * (3.0 - 2.0 * ft)

  uniforms.time.value        = time
  uniforms.pm25.value        = pm25
  uniforms.pm10.value        = pm10
  uniforms.no2.value         = no2
  uniforms.co.value          = co
  uniforms.sensitivity.value = sensitivity

  organism.rotation.y += ORGANISM_SPIN * dt

  // updateHotspots(time)  // TEMP hidden

  updateControls(dt)
  updateApproach(dt, membraneInner)

  // camera in the organism's own space (subsurface material parallax)
  organism.updateMatrixWorld()
  organism.worldToLocal(uniforms.uCameraLocal.value.copy(camera.position))

  // breath → camera pulse. The offset is applied for this render only and then
  // removed, so the camera always returns to its baseline orbit: nothing
  // accumulates, and the orbit controls never see the offset.
  camBase.copy(camera.position)
  camera.position.multiplyScalar(1.0 + pulse * CAMERA_PULSE)
  renderer.render(scene, camera)
  camera.position.copy(camBase)
}

requestAnimationFrame(animate)
