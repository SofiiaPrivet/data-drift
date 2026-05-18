import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import renderer from './renderer.js'
import { CAMERA } from './config.js'

const camera = new THREE.PerspectiveCamera(
  CAMERA.fov,
  window.innerWidth / window.innerHeight,
  CAMERA.near,
  CAMERA.far
)
// positioned along the normal of the plane defined by the three cluster centers
camera.position.set(0.08, -0.14, 0.11)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableZoom = false
controls.enablePan = false
controls.enableDamping = true
controls.dampingFactor = 0.14
controls.rotateSpeed = 0.22
controls.minDistance = CAMERA.radius
controls.maxDistance = CAMERA.radius
controls.minPolarAngle = Math.PI * 0.1
controls.maxPolarAngle = Math.PI * 0.9
controls.target.set(0, 0, 0)
controls.update()

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
})

const keys = new Set()
window.addEventListener('keydown', e => {
  if (e.key.startsWith('Arrow')) e.preventDefault()
  keys.add(e.key)
})
window.addEventListener('keyup', e => keys.delete(e.key))

const _sph = new THREE.Spherical()

export function applyKeyRotation() {
  if (!keys.has('ArrowLeft') && !keys.has('ArrowRight') &&
      !keys.has('ArrowUp')   && !keys.has('ArrowDown'))  return

  const step = 0.018
  _sph.setFromVector3(camera.position)

  if (keys.has('ArrowLeft'))  _sph.theta -= step
  if (keys.has('ArrowRight')) _sph.theta += step
  if (keys.has('ArrowUp'))    _sph.phi    = Math.max(controls.minPolarAngle, _sph.phi - step)
  if (keys.has('ArrowDown'))  _sph.phi    = Math.min(controls.maxPolarAngle, _sph.phi + step)

  _sph.radius = CAMERA.radius
  camera.position.setFromSpherical(_sph)
}

export { camera, controls }
