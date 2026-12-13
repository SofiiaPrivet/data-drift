import particleTexture from '../Assets/light_01.png'

// Berlin coordinates
const LAT = 52.52
const LON = 13.405
export const API_URL = `https://api.openweathermap.org/data/2.5/air_pollution?lat=${LAT}&lon=${LON}&appid=${import.meta.env.VITE_API_KEY}`

// Normalization ceilings (μg/m³) — maps "very poor" air quality to 1.0
export const NORMALIZATION = {
  pm25: 25,
  pm10: 50,
  no2:  50,
  co:   800
}

// Time model. Animation advances by real elapsed time; data smoothing and
// adaptation advance in fixed simulation steps, so neither depends on frame rate.
// The per-frame constants in this project were tuned on a 60 Hz display:
// `referenceFps` converts them, so 60 fps looks exactly as before.
export const TIMING = {
  referenceFps: 60,   // the frame rate the original per-frame constants were tuned at
  simHz:        60,   // fixed simulation rate (data smoothing + adaptation)
  maxFrameDt:   0.1   // s — longer gaps (hidden tab, stalls) are capped so nothing jumps
}

// Rates are per reference step (1 / TIMING.referenceFps s); adaptation.js
// rescales them to the simulation step, so they mean the same at any frame rate.
export const ADAPTATION = {
  damageRate:   0.0015,
  recoveryRate: 0.9996,
  floor:        0.15
}

// Smoothing of incoming air data — two cascaded lags (critically damped:
// S-shaped, no jump, no overshoot). τ in seconds per stage; a change reaches
// ~50 % after ≈1.7 τ and ~95 % after ≈4.7 τ.
export const DATA_SMOOTHING = {
  live:   2.5,   // live readings: 50 % ≈ 4 s, 95 % ≈ 12 s (the data itself changes ~hourly)
  manual: 0.25   // override sliders: 50 % ≈ 0.4 s, 95 % ≈ 1.2 s
}

// Stage 3 — material art direction for the organism membrane.
// 'biological' | 'geological' | 'subsurface' | 'transition' (biological → geological with pollution)
// | 'hybrid' (geological structure with the transition colour) | 'hybrid-vivid' (literal colour transfer)
// ('original' = pre-Stage-3 look, kept for reference)
// On the dev server: ?material=<name> in the URL, or keys 1 / 2 / 3 / 4 (0 = original), switch live.
export const MATERIAL_VARIANT = 'geological'

// Stage 3C — membrane definition & tonal depth (biological, geological, transition).
// Each value is an amount 0…1 for one effect; all 0 = the Stage 3 look.
//   viewerRelief    tonal relief follows the geometry as seen from inside
//                   (near ridges lit, recessed creases dark — previously reversed)
//   foldContrast    tonal separation between near ridges and recessed folds
//   foldCoolDepth   recessed folds slightly deeper and cooler (petrol)
//   broadStructure  broad surface structure (existing bulge layer) shown as soft tone
//   diffuseRelief   diffuse light follows the folds a little more
//   warmHighlight   soft, selective warm highlight on near ridges and thin membrane
//   shadowLift      shadows keep detail (charcoal-petrol) instead of turning black
//   membraneBody    thin areas keep a faint veil, distinct from the dark atmosphere
// Presets for comparison — on the dev server: ?membrane=A|B|C, or keys A / B / C.
export const MEMBRANE_PRESETS = {
  A: { viewerRelief: 0, foldContrast: 0, foldCoolDepth: 0, broadStructure: 0, diffuseRelief: 0, warmHighlight: 0, shadowLift: 0, membraneBody: 0 },
  B: { viewerRelief: 1, foldContrast: 1, foldCoolDepth: 1, broadStructure: 1, diffuseRelief: 0, warmHighlight: 0, shadowLift: 0, membraneBody: 0 },
  C: { viewerRelief: 1, foldContrast: 1, foldCoolDepth: 1, broadStructure: 1, diffuseRelief: 1, warmHighlight: 1, shadowLift: 1, membraneBody: 1 },
}
export const MEMBRANE = { ...MEMBRANE_PRESETS.A }   // active setting — tune values individually

// Stage 4 — close-up readability EXPERIMENTS (not a final solution).
// Each amount 0…1 is faded in by proximity, so the default view is unchanged.
//   fineDetail       X1: finer fold detail (shading only), continuing the fold pattern
//   closeDefinition  X2: crisper fold normals up close + broad bulge slope in the normals
//   rakingLight      X3: a subtle grazing light → local tonal contrast across folds
// Dev server: ?closeup=X1|X2|X3|ALL
export const CLOSEUP_PRESETS = {
  OFF: { fineDetail: 0, closeDefinition: 0, rakingLight: 0 },
  X1:  { fineDetail: 1, closeDefinition: 0, rakingLight: 0 },
  X2:  { fineDetail: 0, closeDefinition: 1, rakingLight: 0 },
  X3:  { fineDetail: 0, closeDefinition: 0, rakingLight: 1 },
  ALL: { fineDetail: 1, closeDefinition: 1, rakingLight: 1 },
}
export const CLOSEUP = { ...CLOSEUP_PRESETS.OFF }   // active setting

// Stage 5 — light paths & particle currents EXPERIMENTS (not a final direction).
// All three follow one shared flow field (flowfield.js). Amounts 0…1.
//   lightCurrents  A: broad, soft light currents in the air, entering through
//                     openings in the membrane; particles inside them brighten
//   filaments      B: thin organic light filaments along the currents
//   flowField      C: particles carried by the shared, slowly changing field
//                     (PM2.5 → fine-particle density, PM10 → larger particles
//                     + vibration, scaled by sensitivity)
// Dev server: ?currents=A|B|C|ALL
export const CURRENTS_PRESETS = {
  OFF: { lightCurrents: 0,   filaments: 0,   flowField: 0 },
  A:   { lightCurrents: 1,   filaments: 0,   flowField: 0 },
  B:   { lightCurrents: 0,   filaments: 1,   flowField: 0 },
  C:   { lightCurrents: 0,   filaments: 0,   flowField: 1 },
  ALL: { lightCurrents: 0.8, filaments: 0.7, flowField: 1 },   // combined prototype — a starting balance, not a decision
}
export const CURRENTS = { ...CURRENTS_PRESETS.OFF }   // active setting

export const PARTICLE = {
  count:     1000,
  maxRadius: 0.90,
  texture:   particleTexture
}

export const CLUSTERS = [
  { x:  0.00,  y:  0.78,  z:  0.00 },  // top
  { x:  0.00,  y: -0.76,  z:  0.15 },  // bottom
  { x:  0.55,  y:  0.15,  z:  0.52 },  // front-right
  { x: -0.52,  y:  0.25,  z:  0.52 },  // front-left
  { x:  0.50,  y: -0.20,  z: -0.57 },  // back-right
  { x: -0.55,  y:  0.35,  z: -0.48 },  // back-left
  { x:  0.75,  y:  0.10,  z: -0.15 },  // right
  { x: -0.72,  y: -0.25,  z:  0.20 },  // left
]

// ── SOUND ─────────────────────────────────────────────────────────────────
// One ambient composition (Ableton set "Data Drift project", 40 BPM, 1 bar = 6 s).
// Its layers are mixed live by the air data; files in public/audio (AAC).
//   loop  — seamless loop (cut from cycle 2 of the export, crossfaded into cycle 3)
//   event — a layer that is mostly silence, stored as its sound only and replayed
//           at `offset` s in every `period` s cycle (sounds exactly like the loop)
//   gainDb — restores the Ableton balance (Core was exported 7 dB quieter)
//   send   — 1 = this layer fed the SPACE reverb in Ableton (proximity reverb here)
//   drive  — what sets its level: 'always' | 'lead' | 'load' | 'pm25' | 'pm25-early' | 'pm10' | 'no2' | 'co'
//   cleanDb — (optional) level in clean air; rises to full as the load rises
//             (curves.effects). The layer never disappears.
export const SOUND = {
  base: '/audio/',
  // phones + tablets: no sound yet — the decoded audio (≈ 176 MB) next to the
  // visuals is too much memory for many phones. true = sound on mobile too.
  mobile: false,
  masterDb: -6,            // headroom: the full mix peaks ≈ +1 dBFS at unity

  // opening: start click → entrance → the WHOLE mix enters at mixStart
  // (bar 2 beat 2, while the bloom is still fading — no gap, no fade-in),
  // plays together for `fullHold`, then glides calmly to the data-driven mix
  mixStart:  7.5,          // s after the entrance starts (user's choice B)
  fullHold:  12,           // s — 2 bars with every layer at full level
  settle:    24,           // s — 4 bars to glide into the state the data asks for
  lateFadeIn: 3,           // s — fade-in when sound is switched on later

  layers: {
    core:         { file: 'core',         kind: 'loop',  gainDb: 7, send: 1, drive: 'always' },
    lead_air:     { file: 'lead_air',     kind: 'loop',  gainDb: 0, send: 1, drive: 'lead' },
    weight:       { file: 'weight',       kind: 'loop',  gainDb: 0, send: 1, drive: 'load' },
    pm25_tension: { file: 'pm25_tension', kind: 'loop',  gainDb: 0, send: 1, drive: 'pm25' },
    pm25_bells:   { file: 'pm25_bells',   kind: 'event', offset: 60,   period: 72, gainDb: 0, send: 1, drive: 'pm25-early' },
    pm10:         { file: 'pm10',         kind: 'loop',  gainDb: 0, send: 1, drive: 'pm10' },
    no2:          { file: 'no2',          kind: 'loop',  gainDb: 0, send: 1, drive: 'no2' },
    co:           { file: 'co',           kind: 'loop',  gainDb: 0, send: 1, drive: 'co' },
    fx1:          { file: 'fx1',          kind: 'event', offset: 12,   period: 72, gainDb: 0, send: 0, drive: 'always' },
    fx2:          { file: 'fx2',          kind: 'event', offset: 48,   period: 72, gainDb: 0, send: 0, drive: 'always', cleanDb: -10 },
    fx3:          { file: 'fx3',          kind: 'event', offset: 40.5, period: 42, gainDb: 0, send: 1, drive: 'always', cleanDb: -10 },
  },
  entrance: { file: 'entrance', gainDb: 0 },
  // camera: her "CAM 2 idea" (2026-12-13), +3 dB by ear over the level of the
  // first camera sound → loudest moment ≈ −25 LUFS, level with the lead
  camera:   { file: 'camera',   gainDb: -7.2, choke: 0.04, wheelGap: 0.4, dragPixels: 6 },

  // data → layer level (smoothstep from → to, on the normalised 0…1 values)
  curves: {
    pollutant:  [0.10, 0.60],   // PM2.5 tension, PM10, NO2, CO
    early:      [0.00, 0.40],   // PM2.5 bells — the first particles
    load:       [0.05, 0.50],   // Weight follows the overall load
    leadBury:   [0.15, 0.70],   // the lead melody sinks under rising load …
    leadFloor:  0.25,           // … but is never gone
    effects:    [0.05, 0.50],   // Mix effects with cleanDb: clean-air level → full
  },
  // overall tone: the mix darkens with the load (low-pass, Hz)
  tone: { clean: 20000, polluted: 5000 },

  // State (adaptation): the whole mix slows like tape and reacts less
  //   minRate — tape speed at full adaptation (0.7 ≈ −6 semitones; 1 = never slows)
  //   gate    — null: slows with adaptation in any air; [from, to]: only as the
  //             load rises through this range (clean air = no slow at all)
  //   Chosen by ear 2026-12-13 (option C): clean air plays at the composed
  //   pitch; the slow comes in only with pollution.
  state: { minRate: 0.7, gate: [0.2, 0.6], reactLoss: 0.5, rateTau: 3 },

  // camera proximity changes the acoustics of the MIX only (0 = default view, 1 = closest)
  proximity: {
    far:   { wet: 0.30, dry: 0.90, lowpass: 9000,  lowShelfDb: 0 },
    close: { wet: 0.04, dry: 1.00, lowpass: 20000, lowShelfDb: 4 },
    reverbSeconds: 5,
  },
}

export const CAMERA = {
  fov:    75,
  near:   0.1,      // at the default position; reduced automatically only when close to the membrane
  far:    1000,
  radius: 0.2,      // orbit radius = distance behind the centre at the default position

  // Approach (wheel / pinch) — the camera travels along its view axis toward
  // the membrane in view. Distances in world units (membrane base radius = 1).
  approach: {
    margin:      0.06,  // soft limit: clearance kept from the closest the membrane can ever come
    hardMargin:  0.03,  // hard limit: never crossed, whatever the easing state
    foldDepth:   0.10,  // typical fold depth beyond that bound (used to size zoom steps)
    wheelStep:   0.13,  // ≈ 12 % of the viewing distance per wheel notch
    pinchGain:   1.0,   // pinch: finger-spread ratio → distance ratio
    softness:    0.35,  // how gently the approach slows down near the soft limit (smaller = softer)
    smoothing:   0.5,   // s — easing time constant of the movement (higher = calmer)
    closeRotate: 0.15   // rotation speed factor at the closest position
  }
}
