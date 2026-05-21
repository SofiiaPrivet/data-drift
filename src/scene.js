import * as THREE from 'three'

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x000000)
scene.fog = new THREE.Fog(0x000000, 2.0, 6)
scene.fog.color.setRGB(0.0, 0.0, 0.0)

export default scene
