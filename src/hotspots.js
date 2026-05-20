import * as THREE from 'three'
import scene from './scene.js'

const HOTSPOTS = [
  {
    position: new THREE.Vector3( 0.00,  0.32, -0.08),
    label: 'Membrane folds',
    pollutants: ['PM₁₀', 'PM₂.₅'],
    description: 'PM₁₀ drives large-scale bulge amplitude. PM₂.₅ controls fold depth and displacement ceiling.',
  },
  {
    position: new THREE.Vector3(-0.30,  0.00, -0.08),
    label: 'Breathing rhythm',
    pollutants: ['PM₁₀', 'NO₂'],
    description: 'PM₁₀ raises breathing frequency and amplitude. NO₂ suppresses the breath — high NO₂ flattens the pulse.',
  },
  {
    position: new THREE.Vector3( 0.30,  0.05, -0.08),
    label: 'Inner light',
    pollutants: ['NO₂', 'CO'],
    description: 'NO₂ raises light intensity. CO shifts color temperature from warm amber toward cold blue.',
  },
  {
    position: new THREE.Vector3( 0.00, -0.30,  0.05),
    label: 'Fog density',
    pollutants: ['CO'],
    description: 'CO compresses fog range — near plane rises, far plane drops. High CO collapses visibility.',
  },
  {
    position: new THREE.Vector3( 0.05,  0.05,  0.32),
    label: 'Particle swarm',
    pollutants: ['PM₁₀', 'CO'],
    description: 'PM₁₀ tightens cluster pull — particles clump harder. CO slows drift speed across the field.',
  },
]

const CSS = `
.hs-dot {
  position: fixed;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: rgba(200, 170, 140, 0.8);
  pointer-events: none;
  z-index: 15;
  transform: translate(-50%, -50%);
  box-sizing: border-box;
}
.hs-dot.active {
  background: rgba(200, 170, 140, 1.0);
}

#hotspot-tooltip {
  position: fixed;
  padding: 12px 14px;
  background: rgba(10, 14, 18, 0.78);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  font-family: ui-monospace, monospace;
  font-size: 11px;
  letter-spacing: 0.03em;
  color: rgba(180, 195, 210, 0.9);
  pointer-events: none;
  max-width: 200px;
  line-height: 1.6;
  border: 1px solid rgba(180, 195, 210, 0.12);
  opacity: 0;
  transition: opacity 0.18s ease;
  z-index: 20;
}
#hotspot-tooltip.visible {
  opacity: 1;
}
.ht-label {
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  opacity: 0.45;
  margin-bottom: 6px;
}
.ht-tags {
  margin-bottom: 7px;
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
}
.ht-tag {
  font-size: 10px;
  letter-spacing: 0.06em;
  color: rgba(180, 195, 210, 0.85);
  border: 1px solid rgba(180, 195, 210, 0.22);
  padding: 1px 5px;
  border-radius: 2px;
}
.ht-desc {
  font-size: 10px;
  line-height: 1.55;
  opacity: 0.55;
}
`

// invisible 3D hit spheres for raycasting
const geoHit    = new THREE.SphereGeometry(0.035, 6, 6)
const hitMeshes = []

for (const h of HOTSPOTS) {
  const hitMat  = new THREE.MeshBasicMaterial({ visible: false })
  const hitMesh = new THREE.Mesh(geoHit, hitMat)
  hitMesh.position.copy(h.position)
  hitMesh.userData.hotspot = h
  scene.add(hitMesh)
  hitMeshes.push(hitMesh)
}

let tooltip      = null
let activeHotspot = null
let camera       = null
let canvas       = null
let dots         = []

const raycaster  = new THREE.Raycaster()
const mouse      = new THREE.Vector2()
const _v         = new THREE.Vector3()

function showTooltip(hotspot, screenX, screenY) {
  activeHotspot = hotspot
  const tags = hotspot.pollutants.map(p => `<span class="ht-tag">${p}</span>`).join('')
  tooltip.innerHTML = `
    <div class="ht-label">${hotspot.label}</div>
    <div class="ht-tags">${tags}</div>
    <div class="ht-desc">${hotspot.description}</div>
  `
  positionTooltip(screenX, screenY)
  tooltip.classList.add('visible')
  syncDotStates()
}

function positionTooltip(screenX, screenY) {
  const margin = 14
  const tw     = 214
  const th     = tooltip.offsetHeight || 100
  let x = screenX + margin
  let y = screenY - th / 2
  if (x + tw > window.innerWidth)  x = screenX - tw - margin
  if (y < margin)                  y = margin
  if (y + th > window.innerHeight) y = window.innerHeight - th - margin
  tooltip.style.left = `${x}px`
  tooltip.style.top  = `${y}px`
}

function hideTooltip() {
  activeHotspot = null
  tooltip.classList.remove('visible')
  syncDotStates()
}

function syncDotStates() {
  for (let i = 0; i < dots.length; i++) {
    dots[i].classList.toggle('active', hitMeshes[i].userData.hotspot === activeHotspot)
  }
}

let downX = 0
let downY = 0

function onMouseDown(e) {
  downX = e.clientX
  downY = e.clientY
}

function onMouseUp(e) {
  const dx = e.clientX - downX
  const dy = e.clientY - downY
  if (Math.sqrt(dx * dx + dy * dy) > 4) return

  const rect = canvas.getBoundingClientRect()
  mouse.x =  ((e.clientX - rect.left) / rect.width)  * 2 - 1
  mouse.y = -((e.clientY - rect.top)  / rect.height) * 2 + 1

  raycaster.setFromCamera(mouse, camera)
  const hits = raycaster.intersectObjects(hitMeshes)

  if (hits.length > 0) {
    const h = hits[0].object.userData.hotspot
    if (activeHotspot === h) {
      hideTooltip()
    } else {
      showTooltip(h, e.clientX, e.clientY)
    }
  } else {
    hideTooltip()
  }
}

function onMouseMove(e) {
  const rect = canvas.getBoundingClientRect()
  mouse.x =  ((e.clientX - rect.left) / rect.width)  * 2 - 1
  mouse.y = -((e.clientY - rect.top)  / rect.height) * 2 + 1

  raycaster.setFromCamera(mouse, camera)
  const hits = raycaster.intersectObjects(hitMeshes)
  canvas.style.cursor = hits.length > 0 ? 'pointer' : ''
}

export function initHotspots(cam, canvasEl) {
  camera = cam
  canvas = canvasEl

  const style = document.createElement('style')
  style.textContent = CSS
  document.head.appendChild(style)

  tooltip = document.createElement('div')
  tooltip.id = 'hotspot-tooltip'
  document.body.appendChild(tooltip)

  for (let i = 0; i < HOTSPOTS.length; i++) {
    const dot = document.createElement('div')
    dot.className = 'hs-dot'
    document.body.appendChild(dot)
    dots.push(dot)
  }

  canvas.addEventListener('mousedown', onMouseDown)
  canvas.addEventListener('mouseup',   onMouseUp)
  canvas.addEventListener('mousemove', onMouseMove)
}

export function updateHotspots(time) {
  for (let i = 0; i < HOTSPOTS.length; i++) {
    _v.copy(HOTSPOTS[i].position).project(camera)

    // hide if behind camera
    if (_v.z > 1.0) {
      dots[i].style.display = 'none'
      continue
    }

    const sx = (_v.x + 1) / 2 * window.innerWidth
    const sy = (1 - (_v.y + 1) / 2) * window.innerHeight

    const isActive = hitMeshes[i].userData.hotspot === activeHotspot
    const speed    = isActive ? 4.0 : 1.8
    const scale    = 0.88 + Math.sin(time * speed + i * 1.3) * 0.12

    dots[i].style.display   = 'block'
    dots[i].style.left      = `${sx}px`
    dots[i].style.top       = `${sy}px`
    dots[i].style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)})`
  }
}
