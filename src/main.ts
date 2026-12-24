import * as THREE from 'three'
import { createEnvironment } from './environment'
import { createRoad } from './road'
import { roadShade } from './road-materials'
import { Route, clamp, smoothstep, wrapAngle } from './route'
import { Simulation, type DriveInput } from './simulation'
import { createVehicle } from './vehicle'
import { createCarShadow } from './car-shadow'
import { DriveAudio } from './audio'
import { qualitySettings, type Quality } from './quality'
import { createSky, horizon, sunlight } from './sky'
import { mountUI, element, routeSectionName, show, showQuality } from './ui'
import './style.css'

mountUI(document.querySelector<HTMLElement>('#app')!)

const saved = localStorage.getItem('hai-van-quality')
let quality: Quality = saved === 'high' || saved === 'medium' ? saved : 'low'
let muted = localStorage.getItem('hai-van-muted') === 'true'
let statsVisible = false
let started = false
let paused = true
let hudVisible = true
let cameraMode = 0
const cameraNames = ['CHASE VIEW', 'HOOD VIEW', 'DRIVER VIEW']
const keys = new Set<string>()

function main() {
  const route = new Route()
  const sim = new Simulation(route)
  sim.recover(1050)
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  element('view').appendChild(renderer.domElement)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(horizon)
  const atmosphere = new THREE.FogExp2(horizon, 0.00052)
  const coastalHaze = new THREE.Color(horizon)
  const ridgeHaze = new THREE.Color(0xbfcfd4)
  scene.fog = atmosphere
  THREE.DefaultLoadingManager.onLoad = () => show('loading', false)
  THREE.DefaultLoadingManager.onError = url => {
    show('loading', false)
    paused = true
    keys.clear()
    audio.setMuted(true)
    element('error-detail').textContent = `Could not load the local landscape texture ${url}. Reload to retry.`
    show('error', true)
  }
  // The authored coordinates are east-positive, north-positive. Reflect east
  // for Three's right-handed render space, with the vehicle and camera mapped
  // explicitly to keep the driver's left/right controls intuitive.
  const scenery = new THREE.Group()
  scenery.scale.x = -1
  scene.add(scenery)
  const sky = createSky(scene)
  const hemisphere = new THREE.HemisphereLight(0xc7e0ff, 0x9b907d, 1.86)
  scene.add(hemisphere)
  const sun = new THREE.DirectionalLight(0xfff0d9, 2.55)
  sun.castShadow = true
  sun.shadow.camera.left = -48
  sun.shadow.camera.right = 48
  sun.shadow.camera.top = 48
  sun.shadow.camera.bottom = -48
  sun.shadow.camera.near = 5
  sun.shadow.camera.far = 270
  sun.shadow.normalBias = 0.075
  sun.shadow.bias = -0.0002
  scene.add(sun, sun.target)
  const road = createRoad(scenery, route)
  // Cull by each section's spatial bounds, including across the switchback.
  // A nearby section can be hundreds of metres away along the alignment.
  road.updateWorldMatrix(true, true)
  road.traverse(object => { object.matrixAutoUpdate = false })
  const sections = road.children.map(object => {
    const bounds = new THREE.Box3().setFromObject(object).getBoundingSphere(new THREE.Sphere())
    bounds.center.x *= -1 // back to logical road space
    return { object, bounds }
  })
  const lastRoadUpdate = new THREE.Vector3(Infinity, 0, Infinity)
  let environment = createEnvironment(scenery, route, quality)
  const vehicle = createVehicle()
  scene.add(vehicle.group)
  const audio = new DriveAudio()
  audio.setMuted(muted)

  const contactShadow = createCarShadow()
  scene.add(contactShadow)

  const camera = new THREE.PerspectiveCamera(62, 1, 0.075, qualitySettings[quality].far)
  const desiredCamera = new THREE.Vector3()
  const desiredLook = new THREE.Vector3()
  const look = new THREE.Vector3()
  const cabinUp = new THREE.Vector3()
  const logicalPosition = new THREE.Vector3()
  const shadowPosition = new THREE.Vector3(Infinity, 0, Infinity)
  let lastShadowYaw = 0
  let lastShadowAt = -Infinity
  let snapCamera = true
  let frameTime = 0
  let elapsed = 0
  let accumulator = 0
  let frames = 0
  let frameWindow = 0
  let fps = 0
  let maxFrameMs = 0
  let completedMaxFrameMs = 0
  let lastHudUpdate = 0
  let facingNorth = true
  let coastalExposure = 1
  const fixedStep = 1 / 60
  const controls: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false }

  function resize() {
    const preset = qualitySettings[quality]
    const ratio = Math.min(window.devicePixelRatio || 1, preset.pixelRatio, preset.maxHeight / window.innerHeight)
    renderer.setPixelRatio(ratio)
    renderer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  function applyQuality(next: Quality, initial = false) {
    if (next !== quality && !initial) {
      show('loading', true)
      environment.dispose()
      environment = createEnvironment(scenery, route, next)
    }
    quality = next
    lastRoadUpdate.x = Infinity
    const preset = qualitySettings[next]
    renderer.shadowMap.enabled = preset.shadows
    renderer.shadowMap.needsUpdate = preset.shadows
    if (sun.shadow.map) {
      sun.shadow.map.dispose()
      sun.shadow.map = null
    }
    sun.shadow.mapSize.set(preset.shadowSize, preset.shadowSize)
    sun.shadow.needsUpdate = true
    camera.far = preset.far
    camera.updateProjectionMatrix()
    resize()
    localStorage.setItem('hai-van-quality', quality)
    showQuality(quality)
  }
  applyQuality(quality, true)
  window.addEventListener('resize', resize)

  function readInput() {
    controls.throttle = Number(keys.has('KeyW') || keys.has('ArrowUp'))
    controls.brake = Number(keys.has('KeyS') || keys.has('ArrowDown'))
    controls.steer = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'))
    controls.handbrake = keys.has('Space')
    return controls
  }
  function changeCamera(mode = (cameraMode + 1) % 3) {
    cameraMode = mode
    camera.fov = mode === 0 ? 62 : mode === 1 ? 75 : 76
    camera.updateProjectionMatrix()
    snapCamera = true
    element('camera-name').textContent = cameraNames[cameraMode]
  }
  function updateCamera(dt: number) {
    const sin = Math.sin(sim.yaw)
    const cos = Math.cos(sim.yaw)
    if (!started) {
      // An elevated live view across the coastline during the opening menu.
      desiredCamera.set(-(sim.x - sin * 15 - cos * 6), sim.y + 6.3, sim.z - cos * 15 + sin * 6)
      desiredLook.set(-(sim.x + sin * 32 + cos * 20), sim.y + 1.5, sim.z + cos * 32 - sin * 20)
    } else if (cameraMode === 0) {
      const trailing = 8.6 + Math.abs(sim.speed) * 0.06
      const cx = sim.x - sin * trailing
      const cz = sim.z - cos * trailing
      desiredCamera.set(-cx, sim.y + 3.0 + Math.abs(sim.speed) * 0.021, cz)
      desiredLook.set(-(sim.x + sin * 11), sim.y + 1.7 + sim.grade * 11, sim.z + cos * 11)
    } else {
      const hood = cameraMode === 1
      const forward = hood ? 1.13 : 0.07
      const side = hood ? 0 : 0.34
      const height = hood ? 1.32 : 1.31
      vehicle.cabin.updateWorldMatrix(true, false)
      desiredCamera.set(side, height, forward).applyMatrix4(vehicle.cabin.matrixWorld)
      desiredLook.set(side, height, forward + 24).applyMatrix4(vehicle.cabin.matrixWorld)
      cabinUp.set(0, 1, 0).transformDirection(vehicle.cabin.matrixWorld)
    }
    const blend = snapCamera || (started && cameraMode !== 0)
      ? 1 : 1 - Math.exp(-dt * 7.2)
    camera.position.lerp(desiredCamera, blend)
    look.lerp(desiredLook, blend)
    camera.up.set(0, 1, 0)
    if (cameraMode === 0 || !started) {
      // Check the final, smoothed position. Smoothing can swing the boom
      // across a cut slope even when the unsmoothed pose clears it.
      const dx = -camera.position.x - sim.x
      const dz = camera.position.z - sim.z
      const anchorY = sim.y + 1.1
      for (let i = 1; i <= 5; i++) {
        const t = i / 5
        const clearance = i === 5 ? 1.25 : 0.7
        const x = sim.x + dx * t
        const z = sim.z + dz * t
        const ground = environment.groundHeight(x, z) ?? route.terrainHeight(x, z)
        camera.position.y = Math.max(camera.position.y, anchorY + (ground + clearance - anchorY) / t)
      }
    } else {
      camera.up.lerp(cabinUp, 0.65)
    }
    camera.lookAt(look)
    sky.position.copy(camera.position)
    snapCamera = false
  }

  function updateVehicle(dt: number) {
    vehicle.group.position.set(-sim.x, sim.y, sim.z)
    vehicle.group.rotation.y = -sim.yaw
    vehicle.update(sim.speed, -sim.steer, sim.braking, paused ? 0 : dt, -sim.grade, -sim.pitch, -sim.roll,
      roadShade(sim.distance, sim.offset))
    contactShadow.position.set(-sim.x, sim.y + 0.046, sim.z)
    const shade = contactShadow.material.uniforms.offset.value
    const sin = Math.sin(sim.yaw), cos = Math.cos(sim.yaw)
    shade.set(-(sunlight.x * cos + sunlight.z * sin), -sunlight.x * sin + sunlight.z * cos)
    shade.multiplyScalar(1.18 / sunlight.y)
    contactShadow.rotation.set(-Math.PI / 2 - sim.grade, -sim.yaw, 0, 'YXZ')
    // The cabin has an open interior and a single-sided windshield.
    logicalPosition.set(sim.x, sim.y, sim.z)
    if (logicalPosition.distanceToSquared(lastRoadUpdate) > 225) {
      lastRoadUpdate.copy(logicalPosition)
      const reach = quality === 'low' ? 780 : quality === 'medium' ? 1000 : 1400
      for (const { object, bounds } of sections) {
        const limit = bounds.radius + (bounds.radius < 8 ? 0.52 : 1) * reach
        object.visible = logicalPosition.distanceToSquared(bounds.center) < limit * limit
      }
    }
    environment.update(elapsed, logicalPosition)
    // Only static scenery is baked into this map. The local car shadow
    // follows the chassis every frame, including between map refreshes.
    if (snapCamera || renderer.shadowMap.needsUpdate || (renderer.shadowMap.enabled && elapsed - lastShadowAt > 0.15 &&
      (shadowPosition.distanceToSquared(logicalPosition) > 36 || Math.abs(wrapAngle(sim.yaw - lastShadowYaw)) > 0.18))) {
      sun.target.position.set(-sim.x - Math.sin(sim.yaw) * 12, sim.y + 1.5, sim.z + Math.cos(sim.yaw) * 12)
      sun.position.copy(sun.target.position).addScaledVector(sunlight, 140)
      shadowPosition.copy(logicalPosition)
      lastShadowYaw = sim.yaw
      lastShadowAt = elapsed
      if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true
    }
  }

  function updateHUD() {
    const distance = clamp(sim.distance, 0, route.length)
    const ridgeMoisture = smoothstep(390, 470, sim.y)
    atmosphere.density = 0.00052 + ridgeMoisture * 0.000045
    atmosphere.color.copy(coastalHaze).lerp(ridgeHaze, ridgeMoisture)
    sky.material.uniforms.haze.value.copy(atmosphere.color)
    const alignment = Math.cos(wrapAngle(sim.yaw - route.sample(distance).heading))
    if (Math.abs(alignment) > 0.25) facingNorth = alignment > 0
    coastalExposure = 1 - smoothstep(70, 430, route.shoreDistance(sim.x, sim.z) + sim.y * 1.2)
    element('speed').textContent = String(Math.round(Math.abs(sim.speed) * 3.6))
    element('gear').textContent = sim.speed < -0.2 ? 'R' : 'D'
    element('distance').textContent = `${(distance / 1000).toFixed(2)} km`
    const remaining = facingNorth ? route.length - distance : distance
    const destination = facingNorth ? 'Lăng Cô' : 'Đà Nẵng'
    element('route-section').textContent = routeSectionName(distance)
    element('remaining').textContent = `${(remaining / 1000).toFixed(2)} km to ${destination}`
    element('progress-fill').style.width = `${distance / route.length * 100}%`
    show('cruise', sim.cruise !== null)
    const atDestination = remaining < 65 && Math.abs(sim.speed) < 3
    if (atDestination) {
      element('finish-heading').textContent = `YOU'VE REACHED ${destination.toLocaleUpperCase('vi')}`
      element('finish-detail').textContent = facingNorth ? 'Take a moment by the lagoon.' : 'Take a moment by Đà Nẵng Bay.'
    }
    show('finish-notice', atDestination)
    if (statsVisible) {
      element('stats').textContent = `${fps.toFixed(0)} FPS · ${renderer.info.render.calls} calls · ${Math.round(renderer.info.render.triangles / 1000)}k tris`
    }
  }
  function syncMenus() {
    show('menu', !started)
    show('pause', started && paused)
    show('hud', started && !paused && hudVisible)
    show('settings', false)
    show('controls', false)
    show('stats', statsVisible)
    element<HTMLButtonElement>('mute-button').textContent = muted ? '×' : '♪'
    element<HTMLInputElement>('audio-option').checked = !muted
  }
  function setMute(value: boolean) {
    muted = value
    audio.setMuted(muted || (started && paused))
    localStorage.setItem('hai-van-muted', String(muted))
    element<HTMLButtonElement>('mute-button').textContent = muted ? '×' : '♪'
    element<HTMLInputElement>('audio-option').checked = !muted
  }
  function startDrive() {
    sim.recover(12)
    started = true
    paused = false
    snapCamera = true
    keys.clear()
    audio.start().catch(error => console.warn('Audio activation:', error))
    audio.setMuted(muted)
    syncMenus()
  }
  function pauseDrive() {
    paused = true
    keys.clear()
    audio.setMuted(true)
    syncMenus()
  }
  function resumeDrive() {
    paused = false
    keys.clear()
    audio.start().catch(error => console.warn('Audio activation:', error))
    audio.setMuted(muted)
    syncMenus()
  }
  function openOverlay(id: 'settings' | 'controls') {
    show('menu', false)
    show('pause', false)
    show(id, true)
  }
  element('start').addEventListener('click', startDrive)
  element('pause-button').addEventListener('click', pauseDrive)
  element('mute-button').addEventListener('click', () => setMute(!muted))
  element('resume').addEventListener('click', resumeDrive)
  element('restart').addEventListener('click', () => {
    sim.recover(12)
    snapCamera = true
    resumeDrive()
  })
  for (const id of ['open-settings', 'pause-settings']) element(id).addEventListener('click', () => openOverlay('settings'))
  for (const id of ['open-controls', 'pause-controls']) element(id).addEventListener('click', () => openOverlay('controls'))
  for (const id of ['close-settings', 'close-controls']) element(id).addEventListener('click', syncMenus)
  document.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach(button => {
    button.addEventListener('click', () => {
      const next = button.dataset.quality as Quality
      if (next !== quality) applyQuality(next)
    })
  })
  element<HTMLInputElement>('audio-option').addEventListener('change', event => setMute(!(event.target as HTMLInputElement).checked))
  element<HTMLInputElement>('stats-option').addEventListener('change', event => {
    statsVisible = (event.target as HTMLInputElement).checked
    show('stats', statsVisible)
  })
  const gameKeyCodes = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyC', 'KeyV', 'KeyR', 'KeyH', 'KeyM', 'Escape', 'KeyF'])
  window.addEventListener('keydown', event => {
    if (!gameKeyCodes.has(event.code)) return
    if (event.target instanceof HTMLInputElement) return
    if (started) event.preventDefault()
    if (!paused) keys.add(event.code)
    if (event.repeat) return
    if (event.code === 'Escape') {
      if (!element('settings').hidden || !element('controls').hidden) syncMenus()
      else if (started) paused ? resumeDrive() : pauseDrive()
      return
    }
    if (event.code === 'KeyF') {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
      else void document.documentElement.requestFullscreen().catch(() => {})
      return
    }
    if (event.code === 'KeyM') setMute(!muted)
    if (!started || paused) return
    if (event.code === 'KeyC') changeCamera()
    if (event.code === 'KeyV') sim.toggleCruise()
    if (event.code === 'KeyR') {
      const direction = Math.cos(wrapAngle(sim.yaw - route.sample(sim.distance).heading)) < 0 ? -1 : 1
      sim.recover(sim.distance, direction)
      snapCamera = true
    }
    if (event.code === 'KeyH') {
      hudVisible = !hudVisible
      show('hud', hudVisible)
    }
  })
  window.addEventListener('keyup', event => keys.delete(event.code))
  window.addEventListener('blur', () => keys.clear())
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keys.clear()
      accumulator = 0
    }
  })
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    paused = true
    element('error-detail').textContent = 'The graphics context was interrupted. Reload to continue, using Low quality if needed.'
    show('error', true)
  })

  function frame(now: number) {
    const realDt = frameTime ? (now - frameTime) / 1000 : 0
    const dt = Math.min(realDt, 0.12)
    frameTime = now
    elapsed += dt
    if (started && !paused) {
      accumulator += dt
      const input = readInput()
      while (accumulator >= fixedStep) {
        sim.step(input, fixedStep)
        accumulator -= fixedStep
      }
    } else {
      accumulator = 0
    }
    updateVehicle(dt)
    updateCamera(dt)
    const driving = started && !paused
    audio.update(driving ? sim.speed : 0, driving ? sim.load : 0, sim.braking, dt,
      driving ? Math.abs(sim.lateralAcceleration) : 0, coastalExposure)
    renderer.render(scene, camera)
    frames++
    frameWindow += realDt
    maxFrameMs = Math.max(maxFrameMs, realDt * 1000)
    if (frameWindow >= 1) {
      fps = frames / frameWindow
      completedMaxFrameMs = maxFrameMs
      frames = 0
      frameWindow = 0
      maxFrameMs = 0
    }
    if (elapsed - lastHudUpdate > 0.08) {
      updateHUD()
      lastHudUpdate = elapsed
    }
    requestAnimationFrame(frame)
  }
  syncMenus()
  requestAnimationFrame(frame)

  // Dev-only inspection hooks for reproducible screenshots and tests.
  if (import.meta.env.DEV) {
    const gl = renderer.getContext()
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
    const rendererName = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    const sightline = new THREE.Raycaster()
    Object.assign(window, {
      __driveDebug: {
        snapshot: () => ({
          speed: sim.speed, distance: sim.distance, offset: sim.offset, yaw: sim.yaw, vehicleY: sim.y,
          routeLength: route.length, facingNorth, grade: sim.grade,
          collisions: sim.collisions, camera: cameraMode, quality, started, paused,
          muted, hudVisible, cruise: sim.cruise, fps, maxFrameMs: completedMaxFrameMs, audio: audio.state,
          renderer: rendererName, calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures,
          geometries: renderer.info.memory.geometries,
          environment: environment.stats(),
          bufferWidth: gl.drawingBufferWidth, bufferHeight: gl.drawingBufferHeight,
          renderedGround: environment.groundHeight(sim.x, sim.z),
          cameraClearance: camera.position.y - (environment.groundHeight(-camera.position.x, camera.position.z)
            ?? route.terrainHeight(-camera.position.x, camera.position.z)),
          cameraMountError: camera.position.distanceTo(desiredCamera),
        }),
        cameraAudit: () => {
          if (cameraMode !== 0) {
            const eye = vehicle.cabin.worldToLocal(camera.position.clone())
            const direction = camera.getWorldDirection(new THREE.Vector3())
            const forward = new THREE.Vector3(0, 0, 1).transformDirection(vehicle.cabin.matrixWorld)
            sightline.set(camera.position, direction)
            sightline.far = 2.6
            return { eye: eye.toArray(), alignment: direction.dot(forward), blocked: sightline.intersectObject(vehicle.cabin).length > 0 }
          }
          const direction = vehicle.group.position.clone().add(new THREE.Vector3(0, 1.1, 0)).sub(camera.position)
          sightline.far = direction.length()
          sightline.set(camera.position, direction.normalize())
          const near = sections.filter(({ object, bounds }) => object.visible
            && logicalPosition.distanceToSquared(bounds.center) <= (bounds.radius + sightline.far) ** 2)
          return { eye: null, alignment: null, blocked: near.some(({ object }) => sightline.intersectObject(object).length > 0) }
        },
        inspect: (distance: number, mode = 0, direction = 1) => {
          started = true
          paused = false
          sim.recover(distance < 12 ? 12 : distance, direction)
          changeCamera(mode)
          syncMenus()
          logicalPosition.set(sim.x, sim.y, sim.z)
          environment.flush(logicalPosition)
          updateVehicle(0)
          updateCamera(0)
          updateHUD()
        },
        setQuality: (next: Quality) => applyQuality(next),
      },
    })
  }
}

try {
  main()
} catch (error) {
  console.error(error)
  show('loading', false)
  element('error-detail').textContent = error instanceof Error ? error.message : String(error)
  show('error', true)
}
