import * as THREE from 'three'
import scene from './scene.js'
import { PARTICLE, CLUSTERS } from './config.js'
import { flowAt } from './flowfield.js'

const count = PARTICLE.count
const positions = new Float32Array(count * 3)

for (let i = 0; i < count; i++) {
  const radius = Math.random() * PARTICLE.maxRadius
  const theta  = Math.random() * Math.PI * 2
  const phi    = Math.acos(2 * Math.random() - 1)
  positions[i * 3]     = radius * Math.sin(phi) * Math.cos(theta)
  positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta)
  positions[i * 3 + 2] = radius * Math.cos(phi)
}

// per-particle brightness — driven each frame by cluster pull + a subtle
// individual twinkle, so clustering/turbulence become visible instead of
// every particle looking identical
const colors = new Float32Array(count * 3).fill(0.5)

const geometry = new THREE.BufferGeometry()
geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))

const texture = new THREE.TextureLoader().load(PARTICLE.texture)

// Two visual layers sharing one physics simulation: micro (PM2.5-scale) dust —
// small, numerous — and rarer macro (PM10-scale) particles — larger, fewer.
// Split purely by draw range + material; the shared position attribute below
// means the per-particle update loop further down stays untouched.
const microCount = Math.round(count * 0.75)
const macroCount = count - microCount

geometry.setDrawRange(0, microCount)

const geometryMacro = new THREE.BufferGeometry()
geometryMacro.setAttribute('position', geometry.attributes.position)
geometryMacro.setAttribute('color',    geometry.attributes.color)
geometryMacro.setDrawRange(microCount, macroCount)

const materialMicro = new THREE.PointsMaterial({
  color:      new THREE.Color('#c8a882'),
  size:       0.007,
  alphaMap:   texture,
  vertexColors: true,
  transparent: true,
  opacity:    0.30,
  depthWrite: false,
  blending:   THREE.AdditiveBlending
})

const materialMacro = new THREE.PointsMaterial({
  color:      new THREE.Color('#c8a882'),
  size:       0.016,
  alphaMap:   texture,
  vertexColors: true,
  transparent: true,
  opacity:    0.45,
  depthWrite: false,
  blending:   THREE.AdditiveBlending
})

const particlesMicro = new THREE.Points(geometry, materialMicro)
const particlesMacro = new THREE.Points(geometryMacro, materialMacro)

const particles = new THREE.Group()
particles.add(particlesMicro, particlesMacro)
particles.visible = true
scene.add(particles)

// cluster centers — copied so we can drift them without mutating config
const clusters = CLUSTERS.map(c => ({ ...c }))

// `frames` = this frame's duration measured in 60 fps frames (dt × 60). All the
// constants below were tuned per frame at 60 fps; they are converted so the
// motion runs at the same real speed at any frame rate:
//   forces / drifts      x += f            →  x += f · frames
//   pulls                x += (t − x) · s  →  s' = 1 − (1 − s)^frames
//   decays               x *= c            →  c' = c^frames
//   random jitter        ±j                →  ±j · √frames   (random walk spreads with √time)
//   random events        p per frame       →  1 − (1 − p)^frames
// ── Stage 5 · C — particles carried by the shared flow field ──────────────
// Every particle follows the same slowly changing field (flowfield.js) at its
// own speed, with a little Brownian drift. Near the membrane the current turns
// along it, so particles circulate continuously — no resets. Pollution acts
// through the documented mapping, scaled by sensitivity: PM2.5 → how many fine
// particles are present, PM10 → how many large ones + their vibration.
const FLOW_SPEED = 0.028                       // units per second at typical field strength
const speedVar = new Float32Array(count)       // 0.55 … 1.45 × — different velocities
const rank     = new Float32Array(count)       // visibility threshold — density fades, never pops
for (let i = 0; i < count; i++) { speedVar[i] = 0.55 + Math.random() * 0.9; rank[i] = Math.random() }
const _f = [0, 0, 0]
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t) }

function updateFlow({ pm25, pm10, sensitivity, slowTime, tSec, dt, reveal }) {
  if (dt <= 0) return
  const pos = geometry.attributes.position.array
  const col = geometry.attributes.color.array
  const fineDensity   = 0.45 + 0.55 * Math.min(pm25 * sensitivity, 1)
  const coarseDensity = 0.35 + 0.65 * Math.min(pm10 * sensitivity, 1)
  const vibration     = 0.012 * pm10 * sensitivity * Math.sqrt(dt)
  const jitter        = 0.0045 * Math.sqrt(dt)            // baseline, even in clean air

  for (let i = 0; i < count; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]
    flowAt(x, y, z, tSec, _f)
    const s = FLOW_SPEED * speedVar[i] * dt
    let sx = _f[0] * s + (Math.random() - 0.5) * jitter
    let sy = _f[1] * s + (Math.random() - 0.5) * jitter
    let sz = _f[2] * s + (Math.random() - 0.5) * jitter
    const macro = i >= microCount
    if (macro && vibration > 0) {
      sx += (Math.random() - 0.5) * vibration; sy += (Math.random() - 0.5) * vibration; sz += (Math.random() - 0.5) * vibration
    }
    // near the membrane the current turns along it (outward part removed)
    const r = Math.hypot(x, y, z) + 1e-6
    const wall = smooth(0.78, 0.90, r)
    if (wall > 0) {
      const out = (sx * x + sy * y + sz * z) / r
      if (out > 0) { sx -= x / r * out * wall; sy -= y / r * out * wall; sz -= z / r * out * wall }
    }
    x += sx; y += sy; z += sz
    const r2 = Math.hypot(x, y, z)
    if (r2 > PARTICLE.maxRadius) { const k = PARTICLE.maxRadius / r2; x *= k; y *= k; z *= k }
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z

    const dens = macro ? coarseDensity : fineDensity
    const vis  = 1 - smooth(dens - 0.06, dens + 0.06, rank[i])
    let glow = 0.55 + Math.sin(slowTime * 0.6 + i * 0.53) * 0.10
    if (reveal) glow = 0.30 + 1.70 * reveal(x, y, z)          // light currents reveal the particles in them
    glow *= vis
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = glow
  }
  geometry.attributes.position.needsUpdate = true
  geometry.attributes.color.needsUpdate = true
}

function update({ pm25, pm10, co, breath, slowTime, time, frames = 1, dt = frames / 60, sensitivity = 1, tSec = 0, flow = 0, reveal = null }) {
  if (flow > 0.5) return updateFlow({ pm25, pm10, sensitivity, slowTime, tSec, dt, reveal })
  if (frames <= 0) return

  const jitterScale   = Math.sqrt(frames)
  const anchorPull    = 1 - Math.pow(1 - 0.0003, frames)
  const boundaryDecay = Math.pow(0.995, frames)

  // ultra-slow cluster drift
  if (Math.random() < 1 - Math.pow(1 - 0.002, frames)) {
    for (const c of clusters) {
      c.x += (Math.random() - 0.5) * 0.005
      c.y += (Math.random() - 0.5) * 0.0005
      c.z += (Math.random() - 0.5) * 0.0005
    }
  }

  const breathInfluence = (breath - 1.0) * 0.5
  const pPositions = geometry.attributes.position
  const pColors    = geometry.attributes.color

  for (let i = 0; i < count; i++) {
    let x = pPositions.getX(i)
    let y = pPositions.getY(i)
    let z = pPositions.getZ(i)

    const prevX = x
    const prevY = y
    const prevZ = z

    // smooth drift (anti-line)
    const id = i * 0.001
    const driftX = Math.sin(y * 1.2 + slowTime * 0.2 + id * 10.0) * Math.cos(z * 0.8 + id * 5.0)
    const driftY = Math.sin(z * 1.2 + slowTime * 0.2 + id * 20.0) * Math.cos(x * 0.8 + id * 7.0)
    const driftZ = Math.sin(x * 1.2 + slowTime * 0.2 + id * 30.0) * Math.cos(y * 0.8 + id * 9.0)
    const len = Math.sqrt(driftX*driftX + driftY*driftY + driftZ*driftZ) + 0.0001
    const pollutionDrive = pm25 * 0.6 + pm10 * 0.4
    const speedFactor = 1.0 + pollutionDrive * 3.0 - co * 0.3

    x += (driftX / len) * 0.00010 * speedFactor * frames
    y += (driftY / len) * 0.00010 * speedFactor * frames
    z += (driftZ / len) * 0.00010 * speedFactor * frames

    x += Math.sin(slowTime + i) * 0.00001 * frames
    y += Math.cos(slowTime + i * 2) * 0.00001 * frames
    z += Math.sin(slowTime + i * 3) * 0.00001 * frames

    // PM2.5 → chaotic turbulence
    const turb = pm25 * 0.0004 * jitterScale
    x += (Math.random() - 0.5) * turb
    y += (Math.random() - 0.5) * turb
    z += (Math.random() - 0.5) * turb

    // breath coupling
    x += breathInfluence * 0.0005 * frames
    y += breathInfluence * 0.0005 * frames
    z += breathInfluence * 0.0005 * frames

    // slow rotating chamber current — all particles share one air mass
    const cx = Math.sin(slowTime * 0.12) * Math.cos(slowTime * 0.07)
    const cy = Math.sin(slowTime * 0.09 + 1.0) * 0.4
    const cz = Math.cos(slowTime * 0.11 + 2.0) * Math.sin(slowTime * 0.06)
    const cLen = Math.sqrt(cx*cx + cy*cy + cz*cz) + 0.0001
    x += (cx / cLen) * 0.00012 * frames
    y += (cy / cLen) * 0.00012 * frames
    z += (cz / cLen) * 0.00012 * frames

    // per-particle buoyancy
    y += Math.sin(time * 0.15 + i * 0.37) * 0.00004 * frames

    // find closest cluster
    let closest = 999
    let target = clusters[0]
    for (const c of clusters) {
      const dx = x - c.x
      const dy = y - c.y
      const dz = z - c.z
      const dist = Math.sqrt(dx*dx + dy*dy + dz*dz)
      if (dist < closest) { closest = dist; target = c }
    }

    const influence = Math.max(0, 1 - closest * 2.2)
    const strength  = influence * influence
    const clusterStrength = 0.004 + pm10 * 0.010

    const clusterPull = 1 - Math.pow(1 - strength * clusterStrength, frames)
    x += (target.x - x) * clusterPull
    y += (target.y - y) * clusterPull
    z += (target.z - z) * clusterPull

    x += (target.x - x) * anchorPull
    y += (target.y - y) * anchorPull
    z += (target.z - z) * anchorPull

    const compression = Math.pow(1 - strength * 0.02, frames)
    x *= compression
    y *= compression
    z *= compression

    // membrane field coupling
    const membraneField =
      Math.sin(x * 3 + slowTime * 0.2) *
      Math.sin(y * 3 + slowTime * 0.2) *
      Math.sin(z * 3 + slowTime * 0.2)

    x += membraneField * 0.0003 * frames
    y += membraneField * 0.0003 * frames
    z += membraneField * 0.0003 * frames

    // membrane collider
    const maxR = PARTICLE.maxRadius
    const r    = Math.sqrt(x*x + y*y + z*z) + 0.000001

    if (r > maxR) {
      const nx = x / r
      const ny = y / r
      const nz = z / r

      x = nx * maxR
      y = ny * maxR
      z = nz * maxR

      const surfaceProximity = Math.max(0, 1.0 - (maxR - r) * 10.0)
      const surfacePush = 1 - Math.pow(1 - Math.min(surfaceProximity * 0.002, 1), frames)
      x -= x * surfacePush
      y -= y * surfacePush
      z -= z * surfacePush

      const vx  = x - prevX
      const vy  = y - prevY
      const vz  = z - prevZ
      const dot = vx * nx + vy * ny + vz * nz
      if (dot > 0) {
        x -= nx * dot
        y -= ny * dot
        z -= nz * dot
      }

      // breathing boundary pulse
      const boundaryPulse = Math.sin(time * 2.0) * 0.002 * frames
      x -= nx * boundaryPulse
      y -= ny * boundaryPulse
      z -= nz * boundaryPulse

      x *= boundaryDecay
      y *= boundaryDecay
      z *= boundaryDecay

      // organism field influence
      const organismField =
        Math.sin(x * 4 + slowTime * 0.2) *
        Math.sin(y * 4 + slowTime * 0.2) *
        Math.sin(z * 4 + slowTime * 0.2)

      x += organismField * 0.0005 * frames
      y += organismField * 0.0005 * frames
      z += organismField * 0.0005 * frames
    }

    pPositions.setXYZ(i, x, y, z)

    // brightness: particles caught in a cluster glow brighter; a slow
    // per-particle twinkle keeps the field from reading as static
    const twinkle = Math.sin(slowTime * 0.6 + i * 0.53) * 0.10
    let glow = Math.min(1.4, Math.max(0.25, 0.35 + strength * 0.85 + twinkle))
    if (reveal) glow *= 0.45 + 1.8 * reveal(x, y, z)        // Stage 5 · A: light currents reveal particles
    pColors.setXYZ(i, glow, glow, glow)
  }

  pPositions.needsUpdate = true
  pColors.needsUpdate = true
}

export { particles, update }
