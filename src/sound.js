import { SOUND, ADAPTATION } from './config.js'

// ── SOUND ─────────────────────────────────────────────────────────────────
// One ambient composition whose layers are mixed live by the air data.
//
//   entrance ─────────────────────────────────────────────┐
//   camera trigger ───────────────────────────────────────┤
//   layer → level ─┬─ dry bus → proximity EQ ─┐            ├─ master → limiter → out
//                  └─ send → reverb → wet ────┴─ tone LP ──┘
//
// The entrance and the camera sound sit outside the mix: data, State and
// proximity never touch them. Everything is scheduled on the audio clock.

const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b)
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t
const dbToGain = db => Math.pow(10, db / 20)

const AC = window.AudioContext || window.webkitAudioContext

// phones and tablets (iPadOS reports itself as a Mac, so also: a touch-only Mac)
const isMobileDevice = () =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ||
  matchMedia('(hover: none) and (pointer: coarse)').matches

let supported = false        // decided in initSound (Web Audio present; not a phone unless SOUND.mobile)

let ctx = null
let master, limiter, mixSum, tone, dryBus, proxLP, proxShelf, dryGain, revIn, wet
let started = false
let muted = false
let introMix = true          // full mix → settle only after the entrance
let mixStartAt = Infinity    // audio-clock time the mix starts
let musical = 0              // musical seconds since mix start (advances at the tape rate)
let lastClock = null
let rate = 1                 // current tape rate (State)
let lastParamUpdate = -1
let cameraVoice = null
let diag = {}                // last State inputs, for the debug readout
const buffers = {}
const layers = {}            // name → { cfg, gain, send, source?, events: Set, next }
let progress = { loaded: 0, total: 0 }
const progressListeners = new Set()
let readyEntrance = null

// ── loading ───────────────────────────────────────────────────────────────
// Created at page load (suspended until the start click) so the audio is
// decoded at the device's own sample rate while the visitor reads the title.
function initSound() {
  supported = !!AC && (SOUND.mobile || !isMobileDevice())
  if (!supported) return
  ctx = new AC({ latencyHint: 'playback' })
  // iOS: play even when the ringer switch is on silent
  if (navigator.audioSession) { try { navigator.audioSession.type = 'playback' } catch (e) { /* older Safari */ } }
  buildGraph()

  const order = ['entrance', 'camera', 'core', 'lead_air', ...Object.keys(SOUND.layers).filter(n => n !== 'core' && n !== 'lead_air')]
  const files = [...new Set(order.map(n => (SOUND.layers[n] || SOUND[n]).file))]
  progress = { loaded: 0, total: files.length }
  const loadOne = async file => {
    try {
      const res = await fetch(`${SOUND.base}${file}.m4a`)
      buffers[file] = await ctx.decodeAudioData(await res.arrayBuffer())
    } catch (e) {
      console.warn('Sound: could not load', file, e)
    }
    progress.loaded++
    progressListeners.forEach(f => f({ ...progress }))
    if (started) startLateLayers()
  }
  readyEntrance = loadOne(SOUND.entrance.file)
  loadOne(SOUND.camera.file)
  for (const f of files.slice(2)) loadOne(f)
}

function onSoundProgress(fn) { progressListeners.add(fn); fn({ ...progress }) }

// ── graph ─────────────────────────────────────────────────────────────────
function buildGraph() {
  master = ctx.createGain()
  master.gain.value = 0
  limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -3
  limiter.knee.value = 0
  limiter.ratio.value = 20
  limiter.attack.value = 0.002
  limiter.release.value = 0.2
  master.connect(limiter).connect(ctx.destination)

  mixSum = ctx.createGain()
  tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.Q.value = 0.5
  tone.frequency.value = SOUND.tone.clean
  mixSum.connect(tone).connect(master)

  dryBus = ctx.createGain()
  proxLP = ctx.createBiquadFilter()
  proxLP.type = 'lowpass'
  proxLP.Q.value = 0.5
  proxShelf = ctx.createBiquadFilter()
  proxShelf.type = 'lowshelf'
  proxShelf.frequency.value = 160
  dryGain = ctx.createGain()
  dryBus.connect(proxLP).connect(proxShelf).connect(dryGain).connect(mixSum)

  revIn = ctx.createGain()
  const conv = ctx.createConvolver()
  conv.normalize = false
  conv.buffer = makeReverb(SOUND.proximity.reverbSeconds)
  wet = ctx.createGain()
  revIn.connect(conv).connect(wet).connect(mixSum)
  setProximity(0, true)

  for (const [name, cfg] of Object.entries(SOUND.layers)) {
    const gain = ctx.createGain()
    gain.gain.value = 0
    gain.connect(dryBus)
    const send = ctx.createGain()
    send.gain.value = cfg.send
    gain.connect(send).connect(revIn)
    layers[name] = { cfg, gain, send, source: null, events: new Set(), next: null }
  }
}

// A big, dark space like the Ableton SPACE return: decorrelated noise,
// exponential decay, getting darker as it fades. Unit energy per channel,
// so `wet` is the reverb level relative to the dry mix.
function makeReverb(seconds) {
  const sr = ctx.sampleRate
  const n = Math.floor(seconds * sr)
  const ir = ctx.createBuffer(2, n, sr)
  const pre = Math.floor(0.025 * sr)
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c)
    let y = 0, energy = 0
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / sr
      const fc = 6000 * Math.pow(0.2, t / seconds)              // 6 kHz → 1.2 kHz
      const a = 1 - Math.exp(-2 * Math.PI * fc / sr)
      y += a * ((Math.random() * 2 - 1) - y)
      const env = Math.exp(-6.9 * t / seconds) * Math.min(1, t / 0.03)
      d[i] = y * env
      energy += d[i] * d[i]
    }
    const k = 1 / Math.sqrt(energy)
    for (let i = 0; i < n; i++) d[i] *= k
  }
  return ir
}

// ── start ─────────────────────────────────────────────────────────────────
// Called from the start click (a user gesture). Plays the entrance, then the
// whole mix enters SOUND.mixStart s later. Resolves with the delay (s) until
// the mix starts — the camera unlocks then.
async function startWithEntrance() {
  if (!supported) return 0
  await ctx.resume()
  started = true
  muted = false
  introMix = true
  await Promise.race([readyEntrance, new Promise(r => setTimeout(r, 4000))])
  const t0 = ctx.currentTime + 0.08
  master.gain.setValueAtTime(dbToGain(SOUND.masterDb), t0)
  const ent = buffers[SOUND.entrance.file]
  if (ent) {
    const src = ctx.createBufferSource()
    src.buffer = ent
    const g = ctx.createGain()
    g.gain.value = dbToGain(SOUND.entrance.gainDb)
    src.connect(g).connect(master)
    src.start(t0)
  }
  beginMix(ent ? t0 + SOUND.mixStart : t0)
  return Math.max(0, mixStartAt - ctx.currentTime)
}

// Sound switched on later (the visitor entered without sound): no entrance,
// the mix fades in straight into the data-driven state.
async function startMixNow() {
  if (!supported) return
  await ctx.resume()
  started = true
  muted = false
  introMix = false
  const t0 = ctx.currentTime + 0.05
  master.gain.setValueAtTime(0, t0)
  master.gain.linearRampToValueAtTime(dbToGain(SOUND.masterDb), t0 + SOUND.lateFadeIn)
  beginMix(t0)
}

function beginMix(at) {
  mixStartAt = at
  musical = 0
  lastClock = at
  for (const L of Object.values(layers)) {
    L.gain.gain.setValueAtTime(introMix ? dbToGain(L.cfg.gainDb) : 0, at)
    if (L.cfg.kind === 'event') {
      // the event cycle that covers musical time 0 may already be under way
      // (e.g. the bells' long ring), so begin with the one that is
      L.next = L.cfg.offset - L.cfg.period
    }
  }
  startLateLayers()
}

// loops start together at mixStart; a loop decoded later joins in step,
// at the position the others have reached
function startLateLayers() {
  if (!started) return
  for (const L of Object.values(layers)) {
    if (L.cfg.kind !== 'loop' || L.source || !buffers[L.cfg.file]) continue
    const buf = buffers[L.cfg.file]
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    src.playbackRate.value = rate
    src.connect(L.gain)
    const now = ctx.currentTime + 0.05
    if (now <= mixStartAt) src.start(mixStartAt)
    else src.start(now, (musical + (now - (lastClock ?? now)) * rate) % buf.duration)
    L.source = src
  }
}

// ── per frame ─────────────────────────────────────────────────────────────
// air: smoothed 0…1 values; sensitivity: adaptation (1 = fresh … floor);
// proximity: 0 = default view … 1 = closest to the membrane
function updateSound({ air, sensitivity, proximity }) {
  if (!started) return
  const now = ctx.currentTime

  // musical clock — advances with the tape rate, on the audio clock (so it
  // keeps time while the tab is hidden and rAF is paused)
  if (now >= mixStartAt) {
    const from = Math.max(lastClock, mixStartAt)
    musical += (now - from) * rate
    lastClock = now
  }

  // after the entrance: every layer at full, normal speed, open tone for
  // fullHold, then a calm glide into the state the data asks for
  const t = now - mixStartAt
  const settled = !introMix ? 1 : t < SOUND.fullHold ? 0 : smooth(t - SOUND.fullHold, 0, SOUND.settle)

  // State → tape rate (pitch and speed together), shared by every mix layer
  const a = clamp((1 - sensitivity) / (1 - ADAPTATION.floor))
  const airLoad = air.pm25 * 0.4 + air.pm10 * 0.2 + air.no2 * 0.25 + air.co * 0.15
  const gate = SOUND.state.gate ? smooth(airLoad, ...SOUND.state.gate) : 1
  const rateTarget = 1 - (1 - SOUND.state.minRate) * a * gate * settled
  diag = { sensitivity, airLoad, gate, settled }
  const step = lastParamUpdate < 0 ? 1 : 1 - Math.exp(-(now - lastParamUpdate) / SOUND.state.rateTau)

  scheduleEvents(now)

  if (now - lastParamUpdate < 0.1) return          // levels: 10 updates per second is plenty
  rate += (rateTarget - rate) * step
  lastParamUpdate = now

  const react = 1 - SOUND.state.reactLoss * a       // adapted → the layers react less
  const v = {
    pm25: air.pm25 * react, pm10: air.pm10 * react,
    no2:  air.no2  * react, co:   air.co   * react,
  }
  const load = v.pm25 * 0.4 + v.pm10 * 0.2 + v.no2 * 0.25 + v.co * 0.15
  const C = SOUND.curves
  const drive = {
    always:       1,
    lead:         1 - (1 - C.leadFloor) * smooth(load, ...C.leadBury),
    load:         smooth(load, ...C.load),
    pm25:         smooth(v.pm25, ...C.pollutant),
    'pm25-early': smooth(v.pm25, ...C.early),
    pm10:         smooth(v.pm10, ...C.pollutant),
    no2:          smooth(v.no2,  ...C.pollutant),
    co:           smooth(v.co,   ...C.pollutant),
  }

  if (t >= 0) {
    for (const L of Object.values(layers)) {
      const d = L.cfg.cleanDb == null ? drive[L.cfg.drive]
        : lerp(dbToGain(L.cfg.cleanDb), 1, smooth(load, ...C.effects))
      const target = lerp(1, d, settled) * dbToGain(L.cfg.gainDb)
      L.gain.gain.setTargetAtTime(target, now, 0.4)
      L.target = target
      // short glide: the audio follows `rate` closely, so the loops stay in
      // step with the musical clock the events are scheduled on
      if (L.source) L.source.playbackRate.setTargetAtTime(rate, now, 0.1)
      for (const ev of L.events) ev.playbackRate.setTargetAtTime(rate, now, 0.1)
    }
  }

  tone.frequency.setTargetAtTime(SOUND.tone.clean * Math.pow(SOUND.tone.polluted / SOUND.tone.clean, clamp(load) * settled), now, 0.5)
  setProximity(proximity)
}

// events: play each layer's sound at its place in the cycle, in musical time
function scheduleEvents(now) {
  if (now < mixStartAt - 0.25) return
  const m = musical + Math.max(0, now - Math.max(lastClock, mixStartAt)) * rate
  const lookahead = 0.25
  for (const L of Object.values(layers)) {
    if (L.cfg.kind !== 'event') continue
    const buf = buffers[L.cfg.file]
    if (!buf) continue
    while (L.next <= m + lookahead) {
      const startM = L.next
      L.next += L.cfg.period
      if (startM + buf.duration <= m) continue                  // already over
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = rate
      src.connect(L.gain)
      const when = Math.max(now, mixStartAt) + Math.max(0, (startM - m) / rate)
      src.start(when, Math.max(0, m - startM))
      L.events.add(src)
      src.onended = () => L.events.delete(src)
    }
  }
}

let proxNow = -1
function setProximity(p, immediate = false) {
  p = clamp(p)
  if (!immediate && Math.abs(p - proxNow) < 0.002) return
  proxNow = p
  const F = SOUND.proximity.far, N = SOUND.proximity.close
  const now = ctx.currentTime
  const set = (param, v) => immediate ? param.setValueAtTime(v, now) : param.setTargetAtTime(v, now, 0.15)
  set(wet.gain, lerp(F.wet, N.wet, p))
  set(dryGain.gain, lerp(F.dry, N.dry, p))
  set(proxLP.frequency, F.lowpass * Math.pow(N.lowpass / F.lowpass, p))
  set(proxShelf.gain, lerp(F.lowShelfDb, N.lowShelfDb, p))
}

// ── camera trigger ────────────────────────────────────────────────────────
// Outside the mix. A new gesture fades the previous sound out quickly instead
// of stacking them.
function playCameraSound() {
  if (!started || muted) return
  const buf = buffers[SOUND.camera.file]
  if (!buf) return
  const now = ctx.currentTime
  if (cameraVoice) {
    cameraVoice.g.gain.setTargetAtTime(0, now, SOUND.camera.choke)
    cameraVoice.src.stop(now + SOUND.camera.choke * 6)
  }
  const src = ctx.createBufferSource()
  src.buffer = buf
  const g = ctx.createGain()
  g.gain.value = dbToGain(SOUND.camera.gainDb)
  src.connect(g).connect(master)
  src.start(now)
  cameraVoice = { src, g }
}

// ── mute / unmute ─────────────────────────────────────────────────────────
function setMuted(m) {
  if (!started) return
  muted = m
  const now = ctx.currentTime
  master.gain.cancelScheduledValues(now)
  master.gain.setTargetAtTime(m ? 0 : dbToGain(SOUND.masterDb), now, 0.15)
}

// the sound button: first press (entered without sound) starts the mix,
// after that it mutes / unmutes. Call from a click. Resolves with the new state.
async function toggleSound() {
  if (!supported) return false
  if (!started) { await startMixNow(); return true }
  setMuted(!muted)
  return !muted
}

function isSoundOn() { return started && !muted }
function soundSupported() { return supported }

// iOS can interrupt audio (calls, other apps): resume on the next touch
window.addEventListener('pointerdown', () => {
  if (started && ctx && ctx.state !== 'running') ctx.resume()
})

// diagnostics (dev server only)
function soundState() {
  if (!ctx) return null
  const lv = {}
  // the level set for each layer (a silent layer's live gain value isn't updated by the browser)
  for (const [n, L] of Object.entries(layers)) lv[n] = +(L.target ?? L.gain.gain.value).toFixed(3)
  return {
    state: ctx.state, time: +ctx.currentTime.toFixed(2), mixStartAt: +mixStartAt.toFixed(2),
    musical: +musical.toFixed(2), rate: +rate.toFixed(3), semitones: +(12 * Math.log2(rate)).toFixed(1),
    sensitivity: +(diag.sensitivity ?? 1).toFixed(3), airLoad: +(diag.airLoad ?? 0).toFixed(3),
    tapeGate: +(diag.gate ?? 1).toFixed(3),
    proximity: +proxNow.toFixed(3),
    wet: +wet.gain.value.toFixed(3), tone: Math.round(tone.frequency.value),
    loaded: progress.loaded, total: progress.total, levels: lv,
    events: Object.fromEntries(Object.entries(layers).filter(([, L]) => L.cfg.kind === 'event').map(([n, L]) => [n, L.next == null ? null : +L.next.toFixed(1)])),
  }
}

export {
  initSound, onSoundProgress, startWithEntrance, startMixNow, updateSound,
  playCameraSound, setMuted, toggleSound, isSoundOn, soundSupported, soundState,
}
