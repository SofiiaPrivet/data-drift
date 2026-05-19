import particleTexture from '../Assets/light_01.png'

// Berlin coordinates
const LAT = 52.52
const LON = 13.405
export const API_URL = `https://api.openweathermap.org/data/2.5/air_pollution?lat=${LAT}&lon=${LON}&appid=${import.meta.env.VITE_API_KEY}`

// Normalization ceilings (μg/m³) — maps "very poor" air quality to 1.0
export const NORMALIZATION = {
  pm25: 75,
  pm10: 200,
  no2:  200,
  co:   10000
}

export const ADAPTATION = {
  damageRate:   0.0015,
  recoveryRate: 0.9996,
  floor:        0.15
}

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
  near:   0.1,
  far:    1000,
  radius: 0.2
}
