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
