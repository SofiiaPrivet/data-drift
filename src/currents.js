import * as THREE from 'three'
import scene from './scene.js'
import renderer from './renderer.js'
import { flowAt } from './flowfield.js'
import { CAMERA, CURRENTS } from './config.js'

// Stage 5 — light paths & particle currents (experiments, selectable).
//   A · light currents — broad soft light volumes, integrated in the membrane
//       shader along each view ray (no geometry, no post-processing)
//   B · filaments      — thin translucent ribbons traced along the flow field
//   C · flow field     — particle motion (particles.js), same field
// All three follow the same flow field (flowfield.js).

const state = { ...CURRENTS }        // amounts 0…1: lightCurrents, filaments, flowField
export const currentsState = state

const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t) }
const _v = [0, 0, 0]


// ═════════════════════════════════════════════════════════════════════════
// A · LIGHT CURRENTS
// Three currents of light entering through openings in the membrane and
// travelling inward, bent by the flow field. Each is a chain of 3 soft
// segments: narrow at the opening, widening as it diffuses, fading into the
// dark before it reaches the far side; a slow brightness pulse travels along.
// The same definition is evaluated in the shader (light in the air in front of
// the membrane + light falling on it) and on the CPU (particles inside a
// current brighten).
// ═════════════════════════════════════════════════════════════════════════
const SHAFTS = 3, SEGS = 3, N = SHAFTS * SEGS
const SEG_LEN = 0.42

export const shaftUniforms = {
  uLightCurrents: { value: state.lightCurrents },
  uShaftA: { value: Array.from({ length: N }, () => new THREE.Vector3()) },
  uShaftB: { value: Array.from({ length: N }, () => new THREE.Vector3()) },
  uShaftP: { value: Array.from({ length: N }, () => new THREE.Vector4()) },   // gu0, gu1, width0, width1
  uShaftQ: { value: Array.from({ length: N }, () => new THREE.Vector4()) },   // intensity, phase, windowLo, windowHi
}

// Openings: base direction on the membrane + slow wander; irregular widths and
// intensities. Placed so the currents cross the far half of the organism (the
// default view looks into it) and keep ≥ 0.4 from the centre, so the camera's
// home orbit (radius 0.2) is never inside one.
const OPENINGS = [
  { dir: [-0.774, 0.545, 0.321], target: [0.056, 0.276, -0.473],  w0: 0.030, w1: 0.095, intensity: 1.00, phase: 0.0 },
  { dir: [0.621, 0.735, -0.273], target: [-0.427, 0.168, -0.198], w0: 0.024, w1: 0.075, intensity: 0.70, phase: 2.1 },
  { dir: [-0.824, -0.34, -0.454], target: [0.024, 0.486, -0.257], w0: 0.036, w1: 0.110, intensity: 0.55, phase: 4.3 },
]

function updateShafts(t) {
  const A = shaftUniforms.uShaftA.value, B = shaftUniforms.uShaftB.value
  const P = shaftUniforms.uShaftP.value, Q = shaftUniforms.uShaftQ.value
  OPENINGS.forEach((o, j) => {
    // the opening wanders slowly over the membrane
    const wx = o.dir[0] + 0.12 * Math.sin(t * 0.021 + j * 1.7)
    const wy = o.dir[1] + 0.12 * Math.sin(t * 0.017 + j * 2.9)
    const wz = o.dir[2] + 0.12 * Math.cos(t * 0.019 + j * 0.8)
    const wl = Math.hypot(wx, wy, wz)
    let px = wx / wl * 0.86, py = wy / wl * 0.86, pz = wz / wl * 0.86
    let dx = o.target[0] - px, dy = o.target[1] - py, dz = o.target[2] - pz
    let dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl
    for (let k = 0; k < SEGS; k++) {
      const i = j * SEGS + k
      A[i].set(px, py, pz)
      // bend the path with the current
      flowAt(px + dx * SEG_LEN * 0.5, py + dy * SEG_LEN * 0.5, pz + dz * SEG_LEN * 0.5, t, _v)
      dx += _v[0] * 0.45; dy += _v[1] * 0.45; dz += _v[2] * 0.45
      dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl
      px += dx * SEG_LEN; py += dy * SEG_LEN; pz += dz * SEG_LEN
      B[i].set(px, py, pz)
      const gu0 = k / SEGS, gu1 = (k + 1) / SEGS
      P[i].set(gu0, gu1, o.w0 + (o.w1 - o.w0) * gu0, o.w0 + (o.w1 - o.w0) * gu1)
      Q[i].set(o.intensity, o.phase, k === 0 ? 0.02 : 0.15, k === SEGS - 1 ? 0.02 : 0.15)
    }
  })
}

// intensity / width along a current — identical formulas in the shader
const shaftIntensity = (gu, phase, time) =>
  smooth(0.0, 0.10, gu) * (1 - smooth(0.60, 1.0, gu)) * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(gu * 7.0 - time * 1.2 + phase)))
const shaftWidth = (w, gu, phase, time) => w * (1 + 0.22 * Math.sin(gu * 11.0 + phase * 1.7 - time * 0.5))

let animTime = 0
// Light density at a point (0 … ~1): how strongly a particle there is lit.
export function shaftDensityAt(x, y, z) {
  const A = shaftUniforms.uShaftA.value, B = shaftUniforms.uShaftB.value
  const P = shaftUniforms.uShaftP.value, Q = shaftUniforms.uShaftQ.value
  let d = 0
  for (let i = 0; i < N; i++) {
    const a = A[i], b = B[i], p = P[i], q = Q[i]
    const ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z
    const len2 = ex * ex + ey * ey + ez * ez
    const u = ((x - a.x) * ex + (y - a.y) * ey + (z - a.z) * ez) / len2
    const win = smooth(-q.z, q.z, u) * (1 - smooth(1 - q.w, 1 + q.w, u))
    if (win <= 0) continue
    const cx = a.x + ex * u - x, cy = a.y + ey * u - y, cz = a.z + ez * u - z
    const uc = Math.min(Math.max(u, 0), 1)
    const gu = p.x + (p.y - p.x) * uc
    const w = shaftWidth(p.z + (p.w - p.z) * uc, gu, q.y, animTime)
    d += win * q.x * shaftIntensity(gu, q.y, animTime) * Math.exp(-(cx * cx + cy * cy + cz * cz) / (w * w))
  }
  return Math.min(d, 1.5)
}


// ═════════════════════════════════════════════════════════════════════════
// B · ORGANIC FILAMENTS
// Streamlines of the flow field, re-traced every frame from fixed seeds, so
// they bend and drift as the currents slowly change. Rendered as thin
// camera-facing ribbons (one draw call), soft across their width, fading at
// the ends, near the membrane and close to the camera; stretches dissolve into
// darkness and a slow pulse of light travels along each one.
// ═════════════════════════════════════════════════════════════════════════
const FIL = 20, PTS = 56, STEP = 0.02
const MEANDER = 0.014          // slow sideways undulation (world units) — organic, not drawn arcs
let fseed = 99173
const frnd = () => (fseed = (fseed * 16807) % 2147483647) / 2147483647
const seeds = Array.from({ length: FIL }, () => {
  const r = 0.18 + 0.55 * Math.cbrt(frnd()), z = 2 * frnd() - 1, a = frnd() * Math.PI * 2, s = Math.sqrt(1 - z * z)
  return { p: [r * s * Math.cos(a), r * z, r * s * Math.sin(a)],
           fil: [0.0018 + frnd() * 0.0032, 0.18 + frnd() * 0.26, frnd() * 6.28, frnd() * 6.28] }   // width, opacity, phase, gap phase
})

const VERTS = FIL * PTS * 2
const fPos  = new Float32Array(VERTS * 3)
const fTan  = new Float32Array(VERTS * 3)
const fSide = new Float32Array(VERTS)
const fAlong = new Float32Array(VERTS)
const fFil  = new Float32Array(VERTS * 4)
const fIdx  = []
for (let f = 0; f < FIL; f++) {
  for (let k = 0; k < PTS; k++) {
    const v = (f * PTS + k) * 2
    fSide[v] = -1; fSide[v + 1] = 1
    fAlong[v] = fAlong[v + 1] = k / (PTS - 1)
    for (let c = 0; c < 4; c++) fFil[v * 4 + c] = fFil[(v + 1) * 4 + c] = seeds[f].fil[c]
    if (k < PTS - 1) fIdx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2)
  }
}
const fGeo = new THREE.BufferGeometry()
fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3))
fGeo.setAttribute('tangent3', new THREE.BufferAttribute(fTan, 3))
fGeo.setAttribute('side', new THREE.BufferAttribute(fSide, 1))
fGeo.setAttribute('along', new THREE.BufferAttribute(fAlong, 1))
fGeo.setAttribute('fil', new THREE.BufferAttribute(fFil, 4))
fGeo.setIndex(fIdx)

export const filamentUniforms = {
  time:        { value: 0 },
  uTint:       { value: new THREE.Color(1, 1, 1) },
  uAmount:     { value: state.filaments },
  uResY:       { value: 720 },
  uTanHalfFov: { value: Math.tan(CAMERA.fov * Math.PI / 360) },
}
const fMat = new THREE.ShaderMaterial({
  uniforms: filamentUniforms,
  transparent: true, depthWrite: false, depthTest: true,
  blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: /* glsl */`
    attribute vec3  tangent3;
    attribute float side;
    attribute float along;
    attribute vec4  fil;              // width, opacity, phase, gap phase
    uniform float uResY;
    uniform float uTanHalfFov;
    varying float vSide;
    varying float vAlong;
    varying float vAlpha;
    varying vec4  vFil;
    void main() {
      vec4 mv  = modelViewMatrix * vec4(position, 1.0);
      vec3 tv  = mat3(modelViewMatrix) * tangent3;
      vec3 off = cross(tv, mv.xyz);
      float ol = length(off);
      off = ol > 1e-7 ? off / ol : vec3(0.0);
      float dist = max(-mv.z, 1e-3);
      float px   = 2.0 * dist * uTanHalfFov / uResY;          // world size of one pixel here
      float w    = fil.x * (0.75 + 0.5 * sin(along * 19.0 + fil.z));
      float wEff = max(w, px * 1.4);                           // never thinner than ~3 px (soft) …
      mv.xyz += off * wEff * side;
      vAlpha = fil.y * (w / wEff) * smoothstep(0.05, 0.22, dist);   // … just fainter (no shimmer); fade at the camera
      vSide = side; vAlong = along; vFil = fil;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    uniform float time;
    uniform vec3  uTint;
    uniform float uAmount;
    varying float vSide;
    varying float vAlong;
    varying float vAlpha;
    varying vec4  vFil;
    void main() {
      float across = exp(-vSide * vSide * 2.5);
      float ends   = smoothstep(0.0, 0.18, vAlong) * (1.0 - smoothstep(0.72, 1.0, vAlong));
      float gaps   = smoothstep(0.35, 0.80, 0.5 + 0.5 * sin(vAlong * 6.3 + vFil.w + time * 0.15))
                   * smoothstep(0.15, 0.60, 0.5 + 0.5 * sin(vAlong * 15.0 + vFil.z * 2.3 - time * 0.07));
      float pulse  = 0.55 + 0.45 * smoothstep(0.2, 1.0, 0.5 + 0.5 * sin(vAlong * 13.0 - time * 1.3 + vFil.z));
      float a = across * ends * gaps * pulse * vAlpha * uAmount;
      vec3 col = mix(vec3(0.73, 0.60, 0.51), vec3(0.68, 0.66, 0.62), vAlong) * uTint;   // existing warm bronze → milky
      gl_FragColor = vec4(col * a, 1.0);
    }`,
})
export const filaments = new THREE.Mesh(fGeo, fMat)
filaments.frustumCulled = false
filaments.renderOrder = 2
filaments.visible = state.filaments > 0
scene.add(filaments)

const _p = [0, 0, 0]
function traceFilaments(t) {
  for (let f = 0; f < FIL; f++) {
    const half = PTS >> 1
    // trace backward then forward from the seed (RK2, unit speed along the current)
    const line = new Array(PTS)
    for (const dirSign of [-1, 1]) {
      _p[0] = seeds[f].p[0]; _p[1] = seeds[f].p[1]; _p[2] = seeds[f].p[2]
      const n = dirSign < 0 ? half + 1 : PTS - half      // backward fills half…0, forward half…PTS−1
      for (let s = 0; s < n; s++) {
        const k = half + dirSign * s
        line[k] = [_p[0], _p[1], _p[2]]
        flowAt(_p[0], _p[1], _p[2], t, _v)
        let l = Math.hypot(_v[0], _v[1], _v[2]) || 1
        const mx = _p[0] + dirSign * _v[0] / l * STEP * 0.5, my = _p[1] + dirSign * _v[1] / l * STEP * 0.5, mz = _p[2] + dirSign * _v[2] / l * STEP * 0.5
        flowAt(mx, my, mz, t, _v)
        l = Math.hypot(_v[0], _v[1], _v[2]) || 1
        const nx = _p[0] + dirSign * _v[0] / l * STEP, ny = _p[1] + dirSign * _v[1] / l * STEP, nz = _p[2] + dirSign * _v[2] / l * STEP
        // stay inside: a streamline reaching the membrane zone stops there
        if (Math.hypot(nx, ny, nz) < 0.86) { _p[0] = nx; _p[1] = ny; _p[2] = nz }
      }
    }
    // meander: a slow, irregular sideways undulation perpendicular to the path
    const ph = seeds[f].fil[2], ph2 = seeds[f].fil[3]
    const base = line.map(q => q.slice())
    for (let k = 1; k < PTS - 1; k++) {
      const a = base[k - 1], b = base[k + 1]
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]
      const tl = Math.hypot(tx, ty, tz)
      if (tl < 1e-6) continue
      tx /= tl; ty /= tl; tz /= tl
      // two perpendiculars to the tangent
      let n1x = ty * 0.31 - tz * 0.82, n1y = tz * 0.48 - tx * 0.31, n1z = tx * 0.82 - ty * 0.48
      const n1l = Math.hypot(n1x, n1y, n1z) || 1; n1x /= n1l; n1y /= n1l; n1z /= n1l
      const n2x = ty * n1z - tz * n1y, n2y = tz * n1x - tx * n1z, n2z = tx * n1y - ty * n1x
      const s = k / (PTS - 1)
      const m1 = MEANDER * Math.sin(s * 9.0 + ph + t * 0.11) * Math.sin(s * 3.1 + ph2)
      const m2 = MEANDER * 0.7 * Math.sin(s * 14.0 + ph2 - t * 0.08)
      line[k][0] = base[k][0] + n1x * m1 + n2x * m2
      line[k][1] = base[k][1] + n1y * m1 + n2y * m2
      line[k][2] = base[k][2] + n1z * m1 + n2z * m2
    }
    for (let k = 0; k < PTS; k++) {
      const p = line[k], prev = line[Math.max(k - 1, 0)], next = line[Math.min(k + 1, PTS - 1)]
      for (let side = 0; side < 2; side++) {
        const v = (f * PTS + k) * 2 + side
        fPos[v * 3] = p[0]; fPos[v * 3 + 1] = p[1]; fPos[v * 3 + 2] = p[2]
        fTan[v * 3] = next[0] - prev[0]; fTan[v * 3 + 1] = next[1] - prev[1]; fTan[v * 3 + 2] = next[2] - prev[2]
      }
    }
  }
  fGeo.attributes.position.needsUpdate = true
  fGeo.attributes.tangent3.needsUpdate = true
}


// ═════════════════════════════════════════════════════════════════════════
// per frame (main.js): tSec = real seconds (flow field), time = animation
// time (pulses, same as the membrane), lightColor = scene light (CO → temperature)
// ═════════════════════════════════════════════════════════════════════════
const _tint = new THREE.Color()
export function updateCurrents(tSec, time, lightColor) {
  animTime = time
  if (state.lightCurrents > 0) updateShafts(tSec)
  if (state.filaments > 0) {
    traceFilaments(tSec)
    filamentUniforms.time.value = time
    _tint.setRGB(1, 1, 1).lerp(lightColor, 0.35)
    const l = 0.299 * _tint.r + 0.587 * _tint.g + 0.114 * _tint.b
    filamentUniforms.uTint.value.setRGB(_tint.r / l, _tint.g / l, _tint.b / l)
    filamentUniforms.uResY.value = renderer.domElement.height
  }
}

// switch experiments at runtime (amounts 0…1); nothing resets
export function setCurrents(params) {
  Object.assign(state, params)
  shaftUniforms.uLightCurrents.value = state.lightCurrents
  filamentUniforms.uAmount.value = state.filaments
  filaments.visible = state.filaments > 0
}
