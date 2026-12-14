import { installSwitch } from './switch'
import { graphite } from './graphite'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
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
scene.background = new T.Color(0x101115)
const pmrem = new T.PMREMGenerator(renderer)
const room = new RoomEnvironment()
scene.environment = pmrem.fromScene(room, 0.035).texture
room.dispose()
pmrem.dispose()
scene.environmentIntensity = 0.43
const camera = new T.PerspectiveCamera(40, 1, 0.002, 12)
const orbit = new OrbitControls(camera, canvas)
orbit.enableDamping = true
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
composer.addPass(new UnrealBloomPass(new T.Vector2(1, 1), 0.064, 0.05, 0.55))
composer.addPass(new OutputPass())

const power = { value: 1 }
function setupLamp(model: T.Group) {
  model.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return
    const mat: T.MeshStandardMaterial = mesh.material
    mesh.castShadow = true
    mesh.receiveShadow = true
    if (mat.name.startsWith('Graphite')) graphite(mat)
    if (!mesh.geometry.getAttribute('_coating') || mat.emissive.getHex() === 0)
      return
    const tint = mat.emissive.clone()
    mat.emissive.set(0)
    mat.color.setRGB(0.045, 0.044, 0.052)
    mat.metalness = 0.49
    mat.roughness = 0.24
    // Same smoky lacquer as the return tube wherever phosphor coverage falls to zero.
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uPower = power
      shader.uniforms.uTint = { value: tint }
      shader.vertexShader =
        `attribute float _coating;
        varying float coverage;
        ` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ncoverage = _coating;',
        )
      shader.fragmentShader =
        `varying float coverage;
        uniform float uPower;
        uniform vec3 uTint;
        ` +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float facing = max(dot(normal,normalize(vViewPosition)),0.);
        float profile = 0.13 + 0.87 * pow(facing, 1.75);
        vec3 glass = outgoingLight * .45 + vec3(.045) + uTint * .085;
        vec3 neon = outgoingLight * .085 + uTint * 3.6 * profile;
        outgoingLight = mix(outgoingLight, mix(glass, neon, uPower), coverage);
        #include <opaque_fragment>`,
        )
    }
  })
  scene.add(model)
  renderer.shadowMap.needsUpdate = true
}
function softbox(position: number[], color: number, power: number) {
  const light = new T.DirectionalLight(color, power)
  light.position.fromArray(position)
  scene.add(light)
  return light
}
const key = softbox([-3, 5, 2], 0xffe7ce, 2.15)
key.castShadow = true
key.shadow.mapSize.set(1024, 1024)
Object.assign(key.shadow.camera, {
  left: -0.24,
  right: 0.24,
  top: 0.29,
  bottom: -0.19,
  near: 5.75,
  far: 6.6,
})
key.shadow.camera.updateProjectionMatrix()
key.shadow.radius = 13
key.shadow.blurSamples = 18
key.shadow.bias = -0.00045
key.shadow.normalBias = 0.00035
softbox([3, 2, 1], 0xbadcff, 0.88)
softbox([0, 4, -4], 0xeaf0ff, 1.1)

// A feathered pool of light with a tight contact shadow around the foot.
const floor = new T.Mesh(
  new T.PlaneGeometry(3, 3),
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uPower: power },
    vertexShader: `varying vec2 p;
    void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p; uniform float uPower;
    float spot(vec2 d){return exp(-dot(d,d));}
    void main(){
      float r=length(p);
      float shade=smoothstep(.049,.068,r)*.65+smoothstep(.049,.106,r)*.35;
      vec3 c=vec3(.042,.043,.05)*(.26+.74*shade);
      c+=uPower*shade*(vec3(.001,.012,.045)*spot((p+vec2(.107,0.))/.087)
        +vec3(.026,.004,.007)*spot((p-vec2(.108,0.))/.085));
      gl_FragColor=vec4(c,spot(p/vec2(.31,.22)));
    }`,
  }),
)
floor.rotation.x = -Math.PI / 2
scene.add(floor)
const shadow = new T.Mesh(
  floor.geometry,
  new T.ShadowMaterial({ opacity: 0.54, depthWrite: false }),
)
shadow.rotation.copy(floor.rotation)
shadow.receiveShadow = true
shadow.renderOrder = 1
shadow.material.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'varying vec2 ground;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nground = position.xy;',
    )
  shader.fragmentShader =
    'varying vec2 ground;\n' +
    shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      'gl_FragColor.a *= 1.-smoothstep(.07,.265,length(ground));',
    )
}
scene.add(shadow)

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
function stopMotion() {
  turnStart = null
  rotate(false)
}
spin.onclick = () => {
  turnStart = null
  rotate(!orbit.autoRotate)
}
orbit.addEventListener('start', stopMotion)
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
  orbit.enableDamping = false
  orbit.update()
  orbit.enableDamping = true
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
  const polar = T.MathUtils.lerp(startPolar, 1.33, k)
  camera.position
    .setFromSphericalCoords(distance, polar, angle)
    .add(orbit.target)
  if (t === 1) turnStart = null
  invalidate()
}
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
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
  orbit.enableDamping = false
  orbit.update()
  orbit.target.copy(defaultTarget)
  camera.position
    .set(0.155, 0.24, 0.958)
    .normalize()
    .multiplyScalar(0.57 * Math.max(1, 0.85 / camera.aspect))
    .add(orbit.target)
  orbit.update()
  orbit.enableDamping = true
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
    devicePixelRatio,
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
      animateView(now)
      updateSwitch(dt, lit)
      orbit.update(dt)
      last = now
      if (!dirty) return
      cool.intensity = 0.011 * power.value
      warm.intensity = 0.006 * power.value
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
