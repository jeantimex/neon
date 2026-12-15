import { MathUtils, Vector2 } from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'

// OrbitControls handles the drag directly. Only integrate motion after release.
export function releaseInertia(
  orbit: OrbitControls,
  reducedMotion: MediaQueryList,
) {
  const velocity = new Vector2()
  const delta = new Vector2()
  let dragging = false
  let lastTime = 0
  let theta = 0
  let phi = 0

  function stop() {
    dragging = false
    velocity.set(0, 0)
  }

  orbit.addEventListener('start', () => {
    stop()
    dragging = true
    theta = orbit.getAzimuthalAngle()
    phi = orbit.getPolarAngle()
    lastTime = performance.now()
  })
  orbit.addEventListener('change', () => {
    if (!dragging) return
    const now = performance.now()
    const dt = Math.max(1, now - lastTime)
    const nextTheta = orbit.getAzimuthalAngle()
    const nextPhi = orbit.getPolarAngle()
    // Take the short way through the azimuth wrap at the back of the lamp.
    const angle = theta - nextTheta
    delta.set(Math.atan2(Math.sin(angle), Math.cos(angle)), phi - nextPhi)
    velocity.lerp(delta.multiplyScalar(1000 / dt), 1 - Math.exp(-dt / 32))
    theta = nextTheta
    phi = nextPhi
    lastTime = now
  })
  orbit.addEventListener('end', () => {
    dragging = false
    const idle = performance.now() - lastTime
    velocity
      .clampLength(0, 6)
      .multiplyScalar(1 - MathUtils.smoothstep(idle, 16, 90))
  })

  function update(dt: number) {
    if (dragging || velocity.lengthSq() === 0) return
    if (reducedMotion.matches || velocity.lengthSq() < 0.0004) return stop()
    // Integrate exponential decay exactly so 60 and 120 Hz coast equally far.
    const decay = Math.exp(-7 * dt)
    const step = (1 - decay) / 7
    if (velocity.x) orbit.rotateLeft(velocity.x * step)
    if (velocity.y) orbit.rotateUp(velocity.y * step)
    velocity.multiplyScalar(decay)
  }
  return { stop, update }
}
