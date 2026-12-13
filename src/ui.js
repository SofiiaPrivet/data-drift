import { NORMALIZATION } from './config.js'
import { setOverride, clearOverride } from './data/airData.js'
import { toggleSound, isSoundOn, soundSupported } from './sound.js'

const CSS = `
#ui-toggle {
  position: fixed;
  top: 24px;
  right: 24px;
  width: 26px;
  height: 26px;
  background: rgba(10, 14, 18, 0.6);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  border: 1px solid rgba(180, 195, 210, 0.18);
  border-radius: 50%;
  color: rgba(180, 195, 210, 0.7);
  font-family: ui-monospace, monospace;
  font-size: 13px;
  line-height: 26px;
  text-align: center;
  cursor: pointer;
  user-select: none;
  z-index: 10;
  transition: background 0.2s, color 0.2s;
}

#ui-toggle:hover {
  background: rgba(30, 40, 52, 0.75);
  color: rgba(180, 195, 210, 1);
}

#ui-fullscreen {
  position: fixed;
  top: 24px;
  left: 24px;
  width: 26px;
  height: 26px;
  background: rgba(10, 14, 18, 0.6);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  border: 1px solid rgba(180, 195, 210, 0.18);
  border-radius: 50%;
  color: rgba(180, 195, 210, 0.7);
  font-size: 12px;
  line-height: 26px;
  text-align: center;
  cursor: pointer;
  user-select: none;
  z-index: 10;
  transition: background 0.2s, color 0.2s;
}

#ui-fullscreen:hover {
  background: rgba(30, 40, 52, 0.75);
  color: rgba(180, 195, 210, 1);
}

#ui-sound {
  position: fixed;
  top: 24px;
  left: 58px;
  width: 26px;
  height: 26px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(10, 14, 18, 0.6);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  border: 1px solid rgba(180, 195, 210, 0.18);
  border-radius: 50%;
  color: rgba(180, 195, 210, 0.7);
  cursor: pointer;
  user-select: none;
  z-index: 10;
}

#ui-sound:hover {
  background: rgba(30, 40, 52, 0.75);
  color: rgba(180, 195, 210, 1);
}

#ui-sound .snd-off           { display: none; }
#ui-sound.muted .snd-on      { display: none; }
#ui-sound.muted .snd-off     { display: inline; }

#ui-fullscreen, #ui-sound, #ui-toggle {
  transition: background 0.2s, color 0.2s, opacity 1.2s ease;
}

/* before the visitor has entered (start screen + entrance): no HUD */
body.dd-pre #ui-fullscreen,
body.dd-pre #ui-sound,
body.dd-pre #ui-toggle,
body.dd-pre #air-ui,
body.dd-pre #nav-hint {
  opacity: 0;
  pointer-events: none;
}

#air-ui {
  position: fixed;
  top: 58px;
  right: 24px;
  padding: 16px 18px;
  background: rgba(10, 14, 18, 0.55);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  font-family: ui-monospace, monospace;
  font-size: 11px;
  letter-spacing: 0.04em;
  color: rgba(180, 195, 210, 0.85);
  pointer-events: none;
  user-select: none;
  width: 220px;
  transition: opacity 0.3s ease;
}

#air-ui.hidden {
  opacity: 0;
  pointer-events: none;
}

.ui-title {
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  opacity: 0.5;
  margin-bottom: 12px;
}

.ui-divider {
  height: 1px;
  background: rgba(180, 195, 210, 0.12);
  margin: 10px 0;
}

.ui-row {
  display: grid;
  grid-template-columns: 44px 1fr 52px;
  align-items: center;
  gap: 8px;
  margin: 7px 0;
}

.ui-label {
  opacity: 0.55;
  white-space: nowrap;
}

.ui-bar-wrap {
  height: 2px;
  background: rgba(180, 195, 210, 0.12);
  border-radius: 1px;
  overflow: hidden;
}

.ui-bar {
  height: 100%;
  width: 0%;
  border-radius: 1px;
  transition: width 1.2s ease, background-color 2s ease;
}

.ui-value {
  text-align: right;
  opacity: 0.7;
}

.ui-sens-row {
  margin-top: 4px;
}

.ui-sens-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 6px;
}

.ui-sens-header span:first-child {
  opacity: 0.55;
}

.ui-sens-header span:last-child {
  font-size: 10px;
  letter-spacing: 0.07em;
  opacity: 0.45;
}

#ui-reaction {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid rgba(180, 195, 210, 0.12);
  font-size: 10px;
  line-height: 1.6;
  letter-spacing: 0.03em;
  opacity: 0.5;
  transition: opacity 1s ease;
}

#nav-hint {
  position: fixed;
  bottom: 32px;
  left: 50%;
  transform: translateX(-50%);
  font-family: ui-monospace, monospace;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: rgba(180, 195, 210, 0.45);
  pointer-events: none;
  user-select: none;
  white-space: nowrap;
  opacity: 1;
  transition: opacity 0.8s ease;
}

#nav-hint.hidden {
  opacity: 0;
}

.ui-override {
  pointer-events: auto;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid rgba(180, 195, 210, 0.12);
}

.ui-override-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.ui-override-header span {
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  opacity: 0.5;
}

#ui-live-toggle {
  background: rgba(180, 195, 210, 0.08);
  border: 1px solid rgba(180, 195, 210, 0.2);
  color: rgba(180, 195, 210, 0.7);
  font-family: ui-monospace, monospace;
  font-size: 10px;
  letter-spacing: 0.06em;
  padding: 2px 8px;
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
}

#ui-live-toggle.manual {
  background: rgba(136, 112, 176, 0.3);
  border-color: rgba(136, 112, 176, 0.5);
  color: rgba(200, 180, 255, 0.9);
}

.ui-slider-row {
  display: grid;
  grid-template-columns: 44px 1fr;
  align-items: center;
  gap: 8px;
  margin: 6px 0;
}

.ui-slider {
  width: 100%;
  -webkit-appearance: none;
  height: 2px;
  background: rgba(180, 195, 210, 0.15);
  border-radius: 1px;
  outline: none;
  cursor: pointer;
}

.ui-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: rgba(180, 195, 210, 0.6);
  cursor: pointer;
  transition: background 0.2s;
}

.ui-slider::-webkit-slider-thumb:hover {
  background: rgba(136, 112, 176, 0.9);
}

.ui-override.active .ui-slider::-webkit-slider-thumb {
  background: rgba(136, 112, 176, 0.9);
}
`

function barColor(co) {
  const t  = Math.min(co, 1)
  const r  = Math.round((1.0 + (0.6 - 1.0) * t) * 200)
  const g  = Math.round((0.85 + (0.7 - 0.85) * t) * 200)
  const b  = Math.round((0.7 + (1.0 - 0.7) * t) * 200)
  return `rgb(${r},${g},${b})`
}

function sensLabel(s) {
  if (s > 0.75) return 'Sensitized'
  if (s > 0.4)  return 'Adapting'
  return 'Normalized'
}

function reactionText({ pm25, pm10, no2, co }, sensitivity) {
  const load = pm25 * 0.4 + pm10 * 0.2 + no2 * 0.25 + co * 0.15

  // find dominant pollutant
  const dominant = [
    { key: 'no2',  val: no2,  weight: 1.2 },
    { key: 'co',   val: co,   weight: 1.1 },
    { key: 'pm25', val: pm25, weight: 1.0 },
    { key: 'pm10', val: pm10, weight: 0.9 },
  ].sort((a, b) => b.val * b.weight - a.val * a.weight)[0].key

  // condition line
  let condition
  if (load < 0.1) {
    condition = 'Atmospheric conditions clear.'
  } else if (load < 0.3) {
    condition = 'Low-level pollutants present.'
  } else if (load < 0.6) {
    condition = 'Moderate contamination detected.'
  } else {
    condition = 'High pollution load.'
  }

  // reaction line — what the organism is doing
  let reaction
  if (load < 0.1) {
    if (sensitivity > 0.75)
      reaction = 'Membrane drift minimal. Organism responsive to trace fluctuations.'
    else
      reaction = 'Air clearing. Sensitivity recovering gradually.'
  } else if (dominant === 'no2') {
    reaction = `NO₂ suppressing respiratory rhythm. Membrane contracting.`
  } else if (dominant === 'co') {
    reaction = `CO thickening the field. Fog density rising, light cooling.`
  } else if (dominant === 'pm25') {
    reaction = `Fine particles intensifying swarm clusters near boundary.`
  } else {
    reaction = `Coarse particulates pulling cluster formation inward.`
  }

  // append sensitivity context if suppressed
  if (sensitivity < 0.4) {
    reaction += ' Prolonged exposure has dulled organism response.'
  } else if (sensitivity < 0.75 && load > 0.2) {
    reaction += ' Adaptive suppression underway.'
  }

  return `${condition} ${reaction}`
}

let els = {}
let panelVisible = true

// preEntry: keep the HUD hidden until revealUI() (after the start screen + entrance)
export function initUI({ preEntry = false } = {}) {
  const style = document.createElement('style')
  style.textContent = CSS
  document.head.appendChild(style)
  if (preEntry) document.body.classList.add('dd-pre')

  document.body.insertAdjacentHTML('beforeend', `
    <div id="ui-fullscreen">&#x26F6;</div>
    <button id="ui-sound" type="button" aria-label="Sound on / off" title="Sound on / off">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor"
           stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M2.5 6h2.4L8.5 3v10L4.9 10H2.5z"/>
        <path class="snd-on"  d="M10.8 5.6a3.4 3.4 0 0 1 0 4.8M12.7 3.9a5.8 5.8 0 0 1 0 8.2"/>
        <path class="snd-off" d="M11 6.2l3.6 3.6M14.6 6.2L11 9.8"/>
      </svg>
    </button>
    <div id="ui-toggle">?</div>
    <div id="air-ui">
      <div class="ui-title">Atmospheric Organism &middot; Berlin</div>
      <div class="ui-divider"></div>
      <div class="ui-row">
        <span class="ui-label">PM₂.₅</span>
        <div class="ui-bar-wrap"><div class="ui-bar" id="bar-pm25"></div></div>
        <span class="ui-value" id="val-pm25">—</span>
      </div>
      <div class="ui-row">
        <span class="ui-label">PM₁₀</span>
        <div class="ui-bar-wrap"><div class="ui-bar" id="bar-pm10"></div></div>
        <span class="ui-value" id="val-pm10">—</span>
      </div>
      <div class="ui-row">
        <span class="ui-label">NO₂</span>
        <div class="ui-bar-wrap"><div class="ui-bar" id="bar-no2"></div></div>
        <span class="ui-value" id="val-no2">—</span>
      </div>
      <div class="ui-row">
        <span class="ui-label">CO</span>
        <div class="ui-bar-wrap"><div class="ui-bar" id="bar-co"></div></div>
        <span class="ui-value" id="val-co">—</span>
      </div>
      <div class="ui-divider"></div>
      <div class="ui-sens-row">
        <div class="ui-sens-header">
          <span>Sensitivity</span>
          <span id="sens-label">—</span>
        </div>
        <div class="ui-bar-wrap"><div class="ui-bar" id="bar-sens"></div></div>
      </div>
      <div id="ui-reaction">—</div>
      <div class="ui-override" id="ui-override">
        <div class="ui-override-header">
          <span>Override</span>
          <button id="ui-live-toggle">LIVE</button>
        </div>
        <div class="ui-slider-row">
          <span class="ui-label">PM₂.₅</span>
          <input class="ui-slider" id="sl-pm25" type="range" min="0" max="1" step="0.01" value="0.3">
        </div>
        <div class="ui-slider-row">
          <span class="ui-label">PM₁₀</span>
          <input class="ui-slider" id="sl-pm10" type="range" min="0" max="1" step="0.01" value="0.3">
        </div>
        <div class="ui-slider-row">
          <span class="ui-label">NO₂</span>
          <input class="ui-slider" id="sl-no2" type="range" min="0" max="1" step="0.01" value="0.3">
        </div>
        <div class="ui-slider-row">
          <span class="ui-label">CO</span>
          <input class="ui-slider" id="sl-co" type="range" min="0" max="1" step="0.01" value="0.3">
        </div>
      </div>
    </div>
    <div id="nav-hint">Drag to orbit &nbsp;·&nbsp; Scroll or pinch to move closer &nbsp;·&nbsp; Arrow keys to rotate</div>
  `)

  els = {
    panel:     document.getElementById('air-ui'),
    toggle:    document.getElementById('ui-toggle'),
    barPm25:   document.getElementById('bar-pm25'),
    barPm10:   document.getElementById('bar-pm10'),
    barNo2:    document.getElementById('bar-no2'),
    barCo:     document.getElementById('bar-co'),
    barSens:   document.getElementById('bar-sens'),
    valPm25:   document.getElementById('val-pm25'),
    valPm10:   document.getElementById('val-pm10'),
    valNo2:    document.getElementById('val-no2'),
    valCo:     document.getElementById('val-co'),
    sensLabel: document.getElementById('sens-label'),
    reaction:  document.getElementById('ui-reaction'),
    navHint:   document.getElementById('nav-hint'),
  }

  els.toggle.addEventListener('click', () => {
    panelVisible = !panelVisible
    els.panel.classList.toggle('hidden', !panelVisible)
  })

  const fsBtn = document.getElementById('ui-fullscreen')
  fsBtn.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen()
      fsBtn.innerHTML = '&#x2715;'
    } else {
      document.exitFullscreen()
      fsBtn.innerHTML = '&#x26F6;'
    }
  })
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) fsBtn.innerHTML = '&#x26F6;'
  })

  // ── OVERRIDE SLIDERS ────────────────────────────────────────────────
  const overrideSection = document.getElementById('ui-override')
  const liveToggle      = document.getElementById('ui-live-toggle')
  const sliders = {
    pm25: document.getElementById('sl-pm25'),
    pm10: document.getElementById('sl-pm10'),
    no2:  document.getElementById('sl-no2'),
    co:   document.getElementById('sl-co'),
  }
  let isManual = false
  const overrideVals = { pm25: 0.3, pm10: 0.3, no2: 0.3, co: 0.3 }

  liveToggle.addEventListener('click', () => {
    isManual = !isManual
    liveToggle.textContent = isManual ? 'MANUAL' : 'LIVE'
    liveToggle.classList.toggle('manual', isManual)
    overrideSection.classList.toggle('active', isManual)
    isManual ? setOverride(overrideVals) : clearOverride()
  })

  Object.entries(sliders).forEach(([key, slider]) => {
    slider.addEventListener('input', () => {
      overrideVals[key] = parseFloat(slider.value)
      if (isManual) setOverride(overrideVals)
    })
  })

  // ── SOUND BUTTON ────────────────────────────────────────────────────
  // entered without sound → the first press starts the mix; then mute / unmute
  const soundBtn = document.getElementById('ui-sound')
  if (!soundSupported()) soundBtn.remove()
  else soundBtn.addEventListener('click', async () => {
    setSoundButton(await toggleSound())
  })
  setSoundButton(isSoundOn())

  if (!preEntry) revealUI()
}

export function setSoundButton(on) {
  document.getElementById('ui-sound')?.classList.toggle('muted', !on)
}

// show the HUD and the navigation hint; the hint goes at the first real
// interaction (drag, scroll, key or touch), not at a mouse move
export function revealUI() {
  document.body.classList.remove('dd-pre')
  setSoundButton(isSoundOn())
  const events = ['pointerdown', 'wheel', 'keydown', 'touchstart']
  const dismiss = () => {
    els.navHint.classList.add('hidden')
    events.forEach(ev => window.removeEventListener(ev, dismiss))
  }
  events.forEach(ev => window.addEventListener(ev, dismiss, { passive: true }))
}

let lastUpdateTime = 0

export function updateUI({ pm25, pm10, no2, co }, sensitivity) {
  const now = performance.now()
  if (now - lastUpdateTime < 500) return
  lastUpdateTime = now

  const color = barColor(co)

  els.barPm25.style.width           = `${pm25 * 100}%`
  els.barPm25.style.backgroundColor = color
  els.valPm25.textContent           = `${Math.round(pm25 * NORMALIZATION.pm25)} μg`

  els.barPm10.style.width           = `${pm10 * 100}%`
  els.barPm10.style.backgroundColor = color
  els.valPm10.textContent           = `${Math.round(pm10 * NORMALIZATION.pm10)} μg`

  els.barNo2.style.width            = `${no2 * 100}%`
  els.barNo2.style.backgroundColor  = color
  els.valNo2.textContent            = `${Math.round(no2 * NORMALIZATION.no2)} μg`

  els.barCo.style.width             = `${co * 100}%`
  els.barCo.style.backgroundColor   = color
  els.valCo.textContent             = `${(co * NORMALIZATION.co / 1000).toFixed(1)} mg`

  els.barSens.style.width           = `${sensitivity * 100}%`
  els.barSens.style.backgroundColor = color
  els.sensLabel.textContent         = sensLabel(sensitivity)

  els.reaction.textContent = reactionText({ pm25, pm10, no2, co }, sensitivity)
}
