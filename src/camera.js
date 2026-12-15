import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import renderer from './renderer.js'
import { CAMERA, TIMING, SOUND } from './config.js'

// Tuned per frame at 60 fps; converted to real time below.
const DAMPING          = 0.14                         // orbit inertia, per reference frame
const ROTATE_SPEED     = 0.22                         // OrbitControls drag speed at the default position
const KEY_ROTATE_SPEED = 0.018 * TIMING.referenceFps  // rad/s (was 0.018 per frame)

const camera = new THREE.PerspectiveCamera(
  CAMERA.fov,
  window.innerWidth / window.innerHeight,
  CAMERA.near,
  CAMERA.far
)
// positioned along the normal of the plane defined by the three cluster centers
camera.position.set(0.08, -0.14, 0.11)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableZoom = false        // approach is handled below (wheel / pinch), not by OrbitControls' dolly
controls.enablePan = false
controls.enableDamping = true
controls.dampingFactor = DAMPING
controls.rotateSpeed = ROTATE_SPEED
controls.minDistance = CAMERA.radius
controls.maxDistance = CAMERA.radius
controls.minPolarAngle = Math.PI * 0.1
controls.maxPolarAngle = Math.PI * 0.9
controls.target.set(0, 0, 0)
controls.update()

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
})

const keys = new Set()
const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
window.addEventListener('keydown', e => {
  if (!ARROWS.includes(e.key)) return
  e.preventDefault()
  if (!interactive) return
  // one movement = one gesture: holding a key, or adding a second arrow to it,
  // doesn't start a new one
  const moving = keys.size > 0
  keys.add(e.key)
  if (!moving) emitGesture('keys')
})
window.addEventListener('keyup', e => keys.delete(e.key))
window.addEventListener('blur', () => keys.clear())   // no keyup arrives once the window loses focus

// ── INTERACTION GATE + GESTURES ──────────────────────────────────────────
// The camera stays still until the opening has played (main.js unlocks it
// when the mix enters). Drag, zoom and arrow-key gestures are reported once at
// their start — the camera sound plays on them.
let interactive = true
const gestureListeners = new Set()

export function setInteractive(on) {
  interactive = on
  controls.enabled = on
  if (!on) keys.clear()
}
export function onCameraGesture(fn) { gestureListeners.add(fn) }
const emitGesture = kind => { if (interactive) gestureListeners.forEach(fn => fn(kind)) }

const DRAG_PIXELS  = SOUND.camera.dragPixels        // movement that turns a press into a drag
const WHEEL_GAP_MS = SOUND.camera.wheelGap * 1000   // a pause this long starts a new zoom gesture
let press = null          // { id, x, y, fired }
let lastWheel = -Infinity
let pinchFired = false

const _sph    = new THREE.Spherical()
const _offset = new THREE.Vector3()
const _dir    = new THREE.Vector3()

// rotation speed factor — lower when close to the membrane (see updateApproach)
let rotateScale = 1

// dt — real seconds since the previous frame. Rotates around the orbit target
// (which is the centre at the default position, as before).
export function applyKeyRotation(dt) {
  if (!interactive) return
  if (!keys.has('ArrowLeft') && !keys.has('ArrowRight') &&
      !keys.has('ArrowUp')   && !keys.has('ArrowDown'))  return

  const step = KEY_ROTATE_SPEED * rotateScale * dt
  _offset.subVectors(camera.position, controls.target)
  _sph.setFromVector3(_offset)

  // the view turns the way the arrow points (the viewer is inside the organism,
  // so the camera itself swings the other way) — same directions as dragging
  if (keys.has('ArrowLeft'))  _sph.theta += step
  if (keys.has('ArrowRight')) _sph.theta -= step
  if (keys.has('ArrowUp'))    _sph.phi    = Math.min(controls.maxPolarAngle, _sph.phi + step)
  if (keys.has('ArrowDown'))  _sph.phi    = Math.max(controls.minPolarAngle, _sph.phi - step)

  _sph.radius = CAMERA.radius
  camera.position.copy(controls.target).add(_offset.setFromSpherical(_sph))
}

// OrbitControls applies damping once per update() call, so drag inertia would
// die out twice as fast at 120 fps. Rescale the 60 fps factor to this frame.
export function updateControls(dt) {
  controls.dampingFactor = 1 - Math.pow(1 - DAMPING, dt * TIMING.referenceFps)
  controls.rotateSpeed   = ROTATE_SPEED * rotateScale
  controls.update(dt)
}


// ── APPROACH — moving closer to the membrane ─────────────────────────────
// The camera always sits on the axis through the organism's centre along its
// own view direction:   position = viewDirection × along
//   along = −0.2   the original view: 0.2 behind the centre, looking through it
//   along >  0     past the centre, travelling toward the membrane in view
// OrbitControls only turns the view direction; |position| = |along| for every
// rotation, so the boundary is a single number that rotation cannot break.
// Close to the membrane, rotating glides the camera along the inner surface at
// a constant distance, so the viewer always faces the interior wall.
//
// Boundary: the vertex shader only ever moves the membrane OUTWARD (fold
// displacement and shader breathing are both ≥ 0), so the closest it can come
// to the centre is the base sphere at the low point of the JS breathing scale:
// membraneInner = 1 − breathingAmplitude (main.js). The camera keeps a margin
// from that guaranteed inner bound — a soft limit it eases into, and a hard
// limit it can never pass.

const HOME = -CAMERA.radius
let along       = HOME       // current position along the view axis
let alongTarget = HOME       // requested by wheel / pinch, eased toward
let limitSoft   = 0.85
let limitHard   = 0.90
let visHome     = 1.25       // apparent viewing distance at the default position

// apparent distance to the surface in view ≈ guaranteed bound + typical fold depth
const visDistance = (a, inner) => inner + CAMERA.approach.foldDepth - a

// factor < 1 moves closer, > 1 moves back. Each step scales the distance still
// left above the soft limit (plus a small constant), so steps are large far
// away, get smaller as the membrane nears, and the camera eases to a stop at
// the limit instead of hitting it — and can always back away again.
function approachBy(factor, inner) {
  const A      = CAMERA.approach
  const minVis = visDistance(limitSoft, inner)       // apparent distance at the soft limit
  const maxVis = visDistance(HOME, inner)            // … at the default position
  const c      = minVis * A.softness
  const excess = visDistance(alongTarget, inner) - minVis
  const next   = Math.min(Math.max((excess + c) * factor - c, 0), maxVis - minVis)
  alongTarget  = inner + A.foldDepth - (minVis + next)
}

let lastInner = 0.95
const el = renderer.domElement

// mouse wheel / trackpad (ctrl + wheel = trackpad pinch on macOS)
el.addEventListener('wheel', e => {
  e.preventDefault()
  if (!interactive) return
  const t = performance.now()
  if (t - lastWheel > WHEEL_GAP_MS) emitGesture('zoom')
  lastWheel = t
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1
  const notches = (e.deltaY * unit) / 100 * (e.ctrlKey ? 3 : 1)
  approachBy(Math.exp(notches * CAMERA.approach.wheelStep), lastInner)
}, { passive: false })

// touch pinch (two fingers). OrbitControls ignores two-finger gestures while
// its own zoom and pan are off, so the two don't compete.
const touches = new Map()
let pinchDist = 0
const pinchSpan = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
el.addEventListener('pointerdown', e => {
  if (!press && (e.pointerType !== 'mouse' || e.button === 0)) {
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, fired: false }
  }
  if (e.pointerType !== 'touch') return
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
  pinchDist = touches.size === 2 ? pinchSpan() : 0
  if (touches.size === 2) pinchFired = false
})
el.addEventListener('pointermove', e => {
  // drag: once per press, when it has really moved
  if (press && e.pointerId === press.id && !press.fired && touches.size < 2 &&
      Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG_PIXELS) {
    press.fired = true
    emitGesture('drag')
  }
  if (!touches.has(e.pointerId)) return
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (touches.size !== 2) return
  const d = pinchSpan()
  if (interactive && pinchDist > 0 && d > 0) {
    if (!pinchFired && Math.abs(d - pinchDist) > 0.5) { pinchFired = true; emitGesture('zoom') }
    approachBy(Math.pow(pinchDist / d, CAMERA.approach.pinchGain), lastInner)
  }
  pinchDist = d
})
const endTouch = e => {
  touches.delete(e.pointerId)
  pinchDist = 0
  if (press && press.id === e.pointerId) press = null
}
el.addEventListener('pointerup', endTouch)
el.addEventListener('pointercancel', endTouch)

// Called every frame after updateControls(). membraneInner: the closest the
// membrane can currently come to the centre (world units).
export function updateApproach(dt, membraneInner) {
  const A = CAMERA.approach
  lastInner = membraneInner
  limitSoft = membraneInner - A.margin
  limitHard = membraneInner - A.hardMargin
  visHome   = visDistance(HOME, membraneInner)

  // ease toward the requested position (frame-rate independent); the limits
  // move with the breathing amplitude, so the request is re-clamped each frame
  alongTarget = Math.min(alongTarget, limitSoft)
  along += (alongTarget - along) * (1 - Math.exp(-dt / A.smoothing))
  along  = Math.min(along, limitHard)                 // never crossed

  // view direction from the orbit controls; rebuild position + pivot from it
  // (recomputed every frame, so nothing can drift)
  _dir.subVectors(controls.target, camera.position).normalize()
  camera.position.copy(_dir).multiplyScalar(along)
  controls.target.copy(camera.position).addScaledVector(_dir, CAMERA.radius)
  camera.lookAt(controls.target)

  // closer → slower rotation, so the surface never rushes past (apparent
  // motion stays roughly what it is at the default position)
  const closeness = visDistance(along, membraneInner) / visHome
  rotateScale = Math.min(Math.max(closeness, A.closeRotate), 1)

  // near plane: unchanged (CAMERA.near) at the default position; shrinks only
  // when close, so the membrane is never cut open by it
  const near = Math.min(Math.max((membraneInner - along) * 0.3, 0.004), CAMERA.near)
  if (Math.abs(near - camera.near) > camera.near * 0.01) {
    camera.near = near
    camera.updateProjectionMatrix()
  }
}

// for diagnostics / tests
export function getApproachState() {
  return { along, alongTarget, limitSoft, limitHard, near: camera.near, rotateScale }
}

// how close the camera is to the membrane: 0 = default view … 1 = closest (sound)
export function getProximity() {
  return Math.min(Math.max((along - HOME) / (limitSoft - HOME), 0), 1)
}

export { camera, controls }
