import { API_URL, NORMALIZATION, DATA_SMOOTHING } from '../config.js'

const KEYS = ['pm25', 'pm10', 'no2', 'co']

// live     — latest reading (normalised 0–1), replaced on every successful poll
// override — manual slider values from the HUD, or null
// lag → smoothed — two cascaded lags towards whichever of the two is active.
//   The organism is drawn from `smoothed`, so new readings glide in instead of
//   jumping; adaptation reads the unsmoothed target (getRawAirData).
const live     = { pm25: 0.3, pm10: 0.3, no2: 0.3, co: 0.3 }
const lag      = { ...live }
const smoothed = { ...live }
let   override = null
let   hasLiveData = false

function snapTo(src) {
  for (const k of KEYS) { lag[k] = src[k]; smoothed[k] = src[k] }
}

async function fetchAirData() {
  try {
    const response = await fetch(API_URL)
    const data = await response.json()

    if (data.list && data.list[0]) {
      const c = data.list[0].components
      live.pm25 = Math.min(c.pm2_5 / NORMALIZATION.pm25, 1)
      live.pm10 = Math.min(c.pm10  / NORMALIZATION.pm10, 1)
      live.no2  = Math.min(c.no2   / NORMALIZATION.no2,  1)
      live.co   = Math.min(c.co    / NORMALIZATION.co,   1)

      // the first reading replaces the placeholder defaults at once (as before,
      // hidden by the opening fade); every later reading is smoothed in
      if (!hasLiveData && !override) snapTo(live)
      hasLiveData = true

      const timestamp = new Date().toLocaleTimeString()
      console.group(`Air Quality — ${timestamp}`)
      console.log('PM2.5 :', live.pm25.toFixed(3))
      console.log('PM10  :', live.pm10.toFixed(3))
      console.log('NO2   :', live.no2.toFixed(3))
      console.log('CO    :', live.co.toFixed(3))
      console.groupEnd()
    }
  } catch (e) {
    console.log('Data fetch error:', e)
  }
}

function startPolling(intervalMs = 10000) {
  fetchAirData()
  setInterval(fetchAirData, intervalMs)
}

// Advance the smoothing by one simulation step of `h` seconds (fixed-step loop
// in main.js), so transitions take the same time at any frame rate.
function stepAirData(h) {
  const target = override ?? live
  const tau    = override ? DATA_SMOOTHING.manual : DATA_SMOOTHING.live
  const a      = 1 - Math.exp(-h / tau)
  for (const k of KEYS) {
    lag[k]      += (target[k] - lag[k])      * a
    smoothed[k] += (lag[k]    - smoothed[k]) * a
  }
}

// what the organism shows — smoothed
function getAirData()    { return smoothed }
// what the organism is exposed to — the current target, unsmoothed (adaptation)
function getRawAirData() { return override ?? live }

function setOverride(values) { override = { ...values } }
function clearOverride()     { override = null }

export { startPolling, stepAirData, getAirData, getRawAirData, setOverride, clearOverride }
