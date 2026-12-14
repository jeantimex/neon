import * as T from 'three'

export function installSwitch(
  model: T.Group,
  canvas: HTMLCanvasElement,
  camera: T.PerspectiveCamera,
  stop: () => void,
  setLight: (on: boolean) => void,
  invalidate: () => void,
) {
  const frame = model.getObjectByName('SwitchFrame')!
  const rocker = model.getObjectByName('SwitchRocker')!
  const ink = model.getObjectByName('SwitchInk')!
  const angle = rocker.rotation.x - frame.rotation.x
  const axis = new T.Vector3(0, 0, -1).applyQuaternion(frame.quaternion)
  const center = rocker.position.clone().addScaledVector(axis, 0.0035)
  const plane = new T.Plane().setFromNormalAndCoplanarPoint(axis, center)
  const ray = new T.Raycaster()
  const pointer = new T.Vector2()
  const point = new T.Vector3()
  const up = new T.Vector3(0, 1, 0).applyQuaternion(frame.quaternion)
  let active: number | null = null

  function hit(e: PointerEvent): boolean | null {
    pointer.set(
      (2 * e.clientX) / innerWidth - 1,
      1 - (2 * e.clientY) / innerHeight,
    )
    ray.setFromCamera(pointer, camera)
    if (ray.ray.direction.dot(axis) > -0.12) return null
    const contact = ray.intersectObjects([rocker, ink, frame], false)[0]
    if (contact) return point.copy(contact.point).sub(center).dot(up) >= 0
    if (e.pointerType === 'touch' && ray.ray.intersectPlane(plane, point)) {
      const radius =
        (22 *
          2 *
          point.distanceTo(camera.position) *
          Math.tan(T.MathUtils.degToRad(camera.fov / 2))) /
        innerHeight
      if (point.distanceTo(center) <= radius)
        return point.sub(center).dot(up) >= 0
    }
    return null
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return
      const on = hit(e)
      if (on === null) return
      e.stopImmediatePropagation()
      stop()
      active = e.pointerId
      canvas.setPointerCapture(active)
      canvas.style.cursor = 'pointer'
      setLight(on)
    },
    true,
  )
  canvas.addEventListener('pointermove', (e) => {
    if (active === null && !e.buttons && e.pointerType === 'mouse')
      canvas.style.cursor = hit(e) !== null ? 'pointer' : ''
  })
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerId !== active) return
      e.stopImmediatePropagation()
      canvas.releasePointerCapture(e.pointerId)
      active = null
    },
    true,
  )
  canvas.addEventListener('lostpointercapture', (e) => {
    if (e.pointerId === active) active = null
  })
  canvas.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' && e.code !== 'Enter') return
    e.preventDefault()
    if (e.repeat) return
    stop()
    setLight(canvas.getAttribute('aria-checked') !== 'true')
  })
  return (dt: number, on: boolean) => {
    const target = frame.rotation.x + (on ? angle : -angle)
    if (rocker.rotation.x === target) return
    const x = T.MathUtils.damp(rocker.rotation.x, target, 38, dt)
    rocker.rotation.x = ink.rotation.x =
      Math.abs(x - target) < 0.002 ? target : x
    invalidate()
  }
}
