import { onSoundProgress, soundSupported } from './sound.js'

// ── START SCREEN ──────────────────────────────────────────────────────────
// Browsers only allow sound after a click, so the piece opens with one.
// The organism is already alive behind it. Text and look are placeholders.
//   onEnter(withSound) — called once, on the visitor's choice

const CSS = `
#dd-intro {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 22px;
  background: radial-gradient(ellipse at center, rgba(5, 7, 10, 0.45) 0%, rgba(5, 7, 10, 0.88) 70%);
  font-family: ui-monospace, monospace;
  color: rgba(180, 195, 210, 0.85);
  user-select: none;
  transition: opacity 1.4s ease;
}
#dd-intro.leaving { opacity: 0; pointer-events: none; }

#dd-intro .dd-title {
  font-size: 15px;
  letter-spacing: 0.42em;
  text-transform: uppercase;
  margin-right: -0.42em;            /* optical centring of the letter-spacing */
}
#dd-intro .dd-sub {
  font-size: 11px;
  letter-spacing: 0.06em;
  text-align: center;
  opacity: 0.6;
  margin-top: -12px;
}
#dd-intro .dd-credits {
  font-size: 10px;
  letter-spacing: 0.06em;
  line-height: 1.8;
  text-align: center;
  opacity: 0.5;
  margin-top: 22px;
}
#dd-intro .dd-actions {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
}
#dd-intro button {
  font: inherit;
  color: inherit;
  cursor: pointer;
  background: none;
  border: none;
}
#dd-intro .dd-enter {
  font-size: 12px;
  letter-spacing: 0.14em;
  padding: 10px 22px;
  background: rgba(10, 14, 18, 0.6);
  border: 1px solid rgba(180, 195, 210, 0.25);
  transition: background 0.2s, border-color 0.2s;
}
#dd-intro .dd-enter:hover,
#dd-intro .dd-enter:focus-visible {
  background: rgba(30, 40, 52, 0.75);
  border-color: rgba(180, 195, 210, 0.5);
  outline: none;
}
#dd-intro .dd-silent {
  font-size: 10px;
  letter-spacing: 0.08em;
  opacity: 0.45;
  padding: 4px 8px;
  transition: opacity 0.2s;
}
#dd-intro .dd-silent:hover,
#dd-intro .dd-silent:focus-visible { opacity: 0.8; outline: none; }
#dd-intro .dd-status {
  position: absolute;
  bottom: 32px;
  font-size: 10px;
  letter-spacing: 0.08em;
  opacity: 0.35;
}
`

export function showIntro({ onEnter }) {
  const style = document.createElement('style')
  style.textContent = CSS
  document.head.appendChild(style)

  const withSound = soundSupported()
  document.body.insertAdjacentHTML('beforeend', `
    <div id="dd-intro">
      <div class="dd-title">Data Drift</div>
      <div class="dd-sub">an organism breathing Berlin's air, live</div>
      <div class="dd-actions">
        ${withSound
          ? `<button class="dd-enter" data-sound="1">Enter &nbsp;·&nbsp; sound on</button>
             <button class="dd-silent" data-sound="0">enter without sound</button>`
          : `<button class="dd-enter" data-sound="0">Enter</button>`}
      </div>
      <div class="dd-credits">
        <div>A work by Sofiia Privét</div>
        <div>Music &amp; sound design by Sonja Sonja</div>
      </div>
      <div class="dd-status">${withSound ? 'best with headphones' : ''}</div>
    </div>
  `)

  const root   = document.getElementById('dd-intro')
  const status = root.querySelector('.dd-status')
  root.querySelector('.dd-enter').focus({ preventScroll: true })

  if (withSound) {
    onSoundProgress(({ loaded, total }) => {
      if (!total || root.classList.contains('leaving')) return
      status.textContent = loaded < total
        ? `loading sound ${loaded} / ${total} · best with headphones`
        : 'best with headphones'
    })
  }

  let entered = false
  root.addEventListener('click', e => {
    const btn = e.target.closest('button')
    if (!btn || entered) return
    entered = true
    root.classList.add('leaving')
    setTimeout(() => root.remove(), 1500)
    onEnter(btn.dataset.sound === '1')     // synchronously: audio must start inside the click
  })
}
