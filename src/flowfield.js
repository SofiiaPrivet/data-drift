// Stage 5 — shared atmospheric flow field.
//
// One low-frequency vector field describes the invisible currents inside the
// organism. It is used by all three Stage 5 experiments, so the light currents
// (A), the filaments (B) and the particle motion (C) all describe the SAME air.
//
//   v = curl( g(r) · A(p, t) )  +  a weak converging part
//
//   A        — a vector potential: seven slowly drifting plane waves with random
//              orientations (0.5–1 wavelength across the organism) → no visible
//              periodicity, no symmetric vortex; phases drift over minutes.
//   g(r)     — 1 in the interior, fading to ~0 at the membrane. Taking the curl
//              of g·A keeps the flow exactly divergence-free AND makes it run
//              along the membrane instead of into it — so particles circulate
//              indefinitely without piling up at the wall or collapsing into
//              clusters (tested: the 5 densest of ~200 cells hold < 15 %).
//   converging part — slowly moving zones where the air gathers a little →
//              occasional, transient density variations; also faded by g.
//
// Deterministic (seeded): every run and every experiment sees the same currents.

let seed = 20261201
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
function unit() {
  const z = 2 * rnd() - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z)
  return [r * Math.cos(a), z, r * Math.sin(a)]
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

const WAVES = []
for (let i = 0; i < 7; i++) {
  const freq = 1.3 + rnd() * 2.2                         // rad per unit (organism radius ≈ 1)
  const k = unit().map(v => v * freq)
  const a0 = unit()
  const s = 1 / (Math.hypot(...cross(k, a0)) || 1)       // equal strength per wave
  const a = a0.map(v => v * s)
  WAVES.push({ k, a, kxa: cross(k, a), phase: rnd() * Math.PI * 2, drift: (rnd() * 2 - 1) * 0.045 })
}
const CONV = []
for (let i = 0; i < 3; i++) {
  const freq = 1.6 + rnd() * 1.6
  CONV.push({ k: unit().map(v => v * freq), phase: rnd() * Math.PI * 2, drift: (rnd() * 2 - 1) * 0.03 })
}
const NORM     = 1 / Math.sqrt(WAVES.length / 2)          // typical |v| ≈ 1 in the interior
const CONV_AMP = 0.08                                     // converging part, relative
const R0 = 0.55, R1 = 0.95                                // g(r): 1 inside R0 → 0 at R1 (membrane zone)

// Writes the flow velocity at (x, y, z), time t (seconds), into out[0..2].
export function flowAt(x, y, z, t, out) {
  const r = Math.hypot(x, y, z) + 1e-9
  const u = Math.min(Math.max((r - R0) / (R1 - R0), 0), 1)
  const g  = 1 - u * u * (3 - 2 * u)
  const gp = -6 * u * (1 - u) / (R1 - R0)                 // dg/dr

  let cx = 0, cy = 0, cz = 0, ax = 0, ay = 0, az = 0
  for (const w of WAVES) {
    const th = w.k[0] * x + w.k[1] * y + w.k[2] * z + w.phase + w.drift * t
    const c = Math.cos(th), s = Math.sin(th)
    cx += w.kxa[0] * c; cy += w.kxa[1] * c; cz += w.kxa[2] * c     // curl A
    ax += w.a[0] * s;   ay += w.a[1] * s;   az += w.a[2] * s       // A
  }
  // curl(g·A) = g·curl A + ∇g × A,  ∇g = g'(r)·n
  const nx = x / r, ny = y / r, nz = z / r
  let vx = (g * cx + gp * (ny * az - nz * ay)) * NORM
  let vy = (g * cy + gp * (nz * ax - nx * az)) * NORM
  let vz = (g * cz + gp * (nx * ay - ny * ax)) * NORM

  for (const c of CONV) {
    const sn = Math.sin(c.k[0] * x + c.k[1] * y + c.k[2] * z + c.phase + c.drift * t) * CONV_AMP * g / Math.hypot(...c.k)
    vx += c.k[0] * sn; vy += c.k[1] * sn; vz += c.k[2] * sn
  }
  out[0] = vx; out[1] = vy; out[2] = vz
  return out
}
