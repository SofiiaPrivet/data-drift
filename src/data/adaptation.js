import { ADAPTATION, TIMING } from '../config.js'

let adaptation = 0.0

// Advance adaptation by one simulation step of `h` seconds. Called from the
// fixed-step loop in main.js, never per rendered frame. Config rates are per
// reference step, so they are rescaled to h (at h = 1/60 s this is exactly the
// original per-frame update).
function update(airData, h = 1 / TIMING.referenceFps) {
  const steps = h * TIMING.referenceFps

  const exposure =
    airData.pm25 * 0.4 +
    airData.pm10 * 0.2 +
    airData.no2  * 0.25 +
    airData.co   * 0.15

  adaptation += exposure * ADAPTATION.damageRate * steps
  adaptation *= Math.pow(ADAPTATION.recoveryRate, steps)
  adaptation  = Math.min(adaptation, 1.0)
}

// stageFactor (0→1) is stage3 from the experience timeline;
// delays the perceptual effect of adaptation during the opening seconds
function getSensitivity(stageFactor = 1.0) {
  const raw = Math.max(ADAPTATION.floor, 1.0 - adaptation)
  return 1.0 - (1.0 - raw) * stageFactor
}

export { update, getSensitivity }
