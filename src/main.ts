import { releaseInertia } from './inertia'
import { captureLetters, tubeLayers } from './glass'
import { installSwitch } from './switch'
import { graphite } from './graphite'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { studio, desktop } from './studio'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { createElement, Rotate3d, FlipVertical2 } from 'lucide'

const canvas = document.querySelector('canvas')!
const renderer = new T.WebGLRenderer({ canvas })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.VSMShadowMap
// Camera motion does not change the fixed light-to-lamp projection.
renderer.shadowMap.autoUpdate = false
const scene = new T.Scene()
studio(renderer, scene)
const camera = new T.PerspectiveCamera(40, 1, 0.002, 12)
const orbit = new OrbitControls(camera, canvas)
orbit.autoRotateSpeed = 0.55
orbit.minDistance = 0.045
orbit.maxDistance = 1.8
orbit.maxTargetRadius = 0.28
orbit.cursor.set(0, 0.13, 0)
const buffer = new T.WebGLRenderTarget(1, 1, {
  type: T.HalfFloatType,
  samples: 4,
})
const composer = new EffectComposer(renderer, buffer)
composer.addPass(new RenderPass(scene, camera))
composer.addPass(new UnrealBloomPass(new T.Vector2(1, 1), 0.035, 0.04, 0.58))
composer.addPass(new OutputPass())

const power = { value: 1 }
function setupLamp(model: T.Group) {
  const tubes: T.Mesh[] = []
  const painted = new Set<T.MeshStandardMaterial>()
  model.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return
    const mat: T.MeshStandardMaterial = mesh.material
    mesh.castShadow = true
    mesh.receiveShadow = true
    if (mat.name.startsWith('Graphite')) painted.add(mat)
    if (mesh.geometry.getAttribute('_coating')) tubes.push(mesh)
  })
  model.updateMatrixWorld(true)
  const letters = captureLetters(renderer, tubes)
  for (const mat of painted) graphite(mat, letters, power)
  for (const mesh of tubes) tubeLayers(mesh, power, letters)
  scene.add(model)
  renderer.shadowMap.needsUpdate = true
}
function softbox(position: number[], color: number, power: number) {
  const light = new T.DirectionalLight(color, power)
  light.position.fromArray(position)
  scene.add(light)
  return light
}
const key = softbox([-4, 5, 1.2], 0xffe7ce, 1.36)
key.castShadow = true
key.shadow.mapSize.set(1024, 1024)
Object.assign(key.shadow.camera, {
  left: -0.24,
  right: 0.24,
  top: 0.29,
  bottom: -0.19,
  near: 6.0,
  far: 7.1,
})
key.shadow.camera.updateProjectionMatrix()
key.shadow.radius = 20
key.shadow.blurSamples = 18
key.shadow.bias = -0.00045
key.shadow.normalBias = 0.00035
softbox([3, 2, 1], 0xbadcff, 0.38)
softbox([0, 4, -4], 0xffe4c0, 0.7)

desktop(scene, power)

// Broad colored spill on the pedestal follows the tube's ignition pulses.
const cool = new T.PointLight(0x47baff, 0, 0.29)
const warm = new T.PointLight(0xff6739, 0, 0.29)
cool.position.set(-0.105, 0.172, 0.038)
warm.position.set(0.09, 0.165, 0.026)
scene.add(cool, warm)

const button = (id: string) =>
  document.querySelector<HTMLButtonElement>('#' + id)!
const spin = button('spin'),
  rear = button('rear')
rear.prepend(createElement(FlipVertical2))
spin.prepend(createElement(Rotate3d))
function rotate(on: boolean) {
  orbit.autoRotate = on
  spin.setAttribute('aria-pressed', String(on))
}
const defaultTarget = new T.Vector3(0, 0.123, 0)
let targetAngle = 0
let turnStart: number | null = null
let startAngle = 0,
  startDistance = 0,
  startPolar = 0
const startTarget = new T.Vector3()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const inertia = releaseInertia(orbit, reducedMotion)
function stopMotion() {
  inertia.stop()
  turnStart = null
  rotate(false)
}
spin.onclick = () => {
  inertia.stop()
  turnStart = null
  rotate(!orbit.autoRotate)
}
orbit.addEventListener('start', () => {
  turnStart = null
  rotate(false)
})
function isRear() {
  // A second tap during the animation reverses the intended destination.
  return turnStart === null
    ? Math.cos(orbit.getAzimuthalAngle()) < 0
    : targetAngle !== 0
}
function syncSide() {
  const pressed = String(isRear())
  if (rear.getAttribute('aria-pressed') !== pressed)
    rear.setAttribute('aria-pressed', pressed)
}
rear.onclick = () => {
  const toRear = !isRear()
  stopMotion()
  startTarget.copy(orbit.target)
  startDistance = orbit.getDistance()
  startPolar = orbit.getPolarAngle()
  startAngle = orbit.getAzimuthalAngle()
  targetAngle = toRear ? (startAngle < 0 ? -Math.PI : Math.PI) : 0
  turnStart = performance.now()
  syncSide()
}
function animateView(now: number) {
  if (turnStart === null) return
  const t = reducedMotion.matches
    ? 1
    : T.MathUtils.clamp((now - turnStart) / 900, 0, 1)
  const k = t * t * (3 - 2 * t)
  const angle = T.MathUtils.lerp(startAngle, targetAngle, k)
  orbit.target.copy(startTarget).lerp(defaultTarget, k)
  const distance = T.MathUtils.lerp(
    startDistance,
    0.57 * Math.max(1, 0.85 / camera.aspect),
    k,
  )
  const polar = T.MathUtils.lerp(startPolar, 1.288, k)
  camera.position
    .setFromSphericalCoords(distance, polar, angle)
    .add(orbit.target)
  if (t === 1) turnStart = null
  invalidate()
}
type Frame = [ms: number, intensity: number]
// One continuous tube shares a single ignition pulse. Camera and room lights stay steady.
const ignition: Frame[] = [
  [52, 0.3],
  [115, 0.065],
  [165, 0.82],
  [207, 0.56],
  [255, 0.91],
  [315, 0.84],
  [475, 1],
]
const extinction: Frame[] = [
  [65, 0.21],
  [115, 0.065],
  [147, 0.28],
  [208, 0.055],
  [340, 0],
]
let lit = true
let pulse: Frame[] = []
let pulseStart = 0
function updateLamp(now: number) {
  if (!pulse.length) return
  const elapsed = now - pulseStart
  while (pulse.length > 1 && elapsed >= pulse[1][0]) pulse.shift()
  const [t0, v0] = pulse[0]
  if (pulse.length === 1) {
    power.value = v0
    pulse = []
  } else {
    const [t1, v1] = pulse[1]
    const t = T.MathUtils.clamp((elapsed - t0) / (t1 - t0), 0, 1)
    power.value = T.MathUtils.lerp(v0, v1, t * t * (3 - 2 * t))
  }
  invalidate()
}
function setLight(on: boolean) {
  if (lit === on) return
  lit = on
  canvas.setAttribute('aria-checked', String(lit))
  pulseStart = performance.now()
  const frames: Frame[] = reducedMotion.matches
    ? [[120, Number(lit)]]
    : lit
      ? ignition
      : extinction
  pulse = [[0, power.value], ...frames]
}
let dirty = true
function invalidate() {
  dirty = true
}
orbit.addEventListener('change', () => {
  syncSide()
  invalidate()
})
function home() {
  stopMotion()
  orbit.target.copy(defaultTarget)
  camera.position
    .set(0.172, 0.279, 0.946)
    .normalize()
    .multiplyScalar(0.57 * Math.max(1, 0.85 / camera.aspect))
    .add(orbit.target)
  orbit.update()
  invalidate()
}
let oldFit = 0
function resize() {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  const fit = Math.max(1, 0.85 / camera.aspect)
  if (oldFit)
    camera.position
      .sub(orbit.target)
      .multiplyScalar(fit / oldFit)
      .add(orbit.target)
  oldFit = fit
  const ratio = Math.min(
    Math.max(devicePixelRatio, 1.4),
    2,
    Math.sqrt(3200000 / (innerWidth * innerHeight)),
  )
  renderer.setPixelRatio(ratio)
  renderer.setSize(innerWidth, innerHeight)
  composer.setPixelRatio(ratio)
  composer.setSize(innerWidth, innerHeight)
  invalidate()
}
window.addEventListener('resize', resize)
resize()
home()
const status = document.querySelector<HTMLElement>('#status')!
new GLTFLoader().load(
  import.meta.env.BASE_URL + 'lamp.glb',
  ({ scene: model }) => {
    setupLamp(model)
    const updateSwitch = installSwitch(
      model,
      canvas,
      camera,
      stopMotion,
      setLight,
      invalidate,
    )
    let firstFrame = true
    rotate(!reducedMotion.matches)
    let last = performance.now()
    renderer.setAnimationLoop((now) => {
      updateLamp(now)
      const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1)
      inertia.update(dt)
      animateView(now)
      updateSwitch(dt, lit)
      orbit.update(dt)
      last = now
      if (!dirty) return
      cool.intensity = 0.005 * power.value
      warm.intensity = 0.002 * power.value
      composer.render()
      if (firstFrame) {
        firstFrame = false
        requestAnimationFrame(() => {
          document.querySelector('main')!.inert = false
          status.classList.add('ready')
          Promise.all(
            status.getAnimations().map((animation) => animation.finished),
          ).then(() => status.remove())
        })
      }
      dirty = false
    })
  },
  undefined,
  (error) => {
    console.error(error)
    status.textContent =
      'Could not load the lamp. Refresh the page to try again.'
  },
)
