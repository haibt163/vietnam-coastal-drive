// Run against an isolated Vite checkout of each revision. No production hooks.
import { chromium } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const [folder, port = '5173', task = 'capture', seconds = '35', presets = 'low,medium,high'] = process.argv.slice(2)
const fullPass = task === 'traverse-m03'
const matchM02 = task === 'match-m02'
const requestedDirection = Number(process.env.DIRECTION) === -1 ? -1 : 1
const rate = fullPass ? Number(process.env.QA_RATE || 1) : 1
const directions = fullPass && process.env.QA_REPEAT === '1' ? [1, -1, 1] : [requestedDirection]
if (!Number.isFinite(rate) || rate < 1 || rate > 12) throw Error('QA_RATE must be between 1 and 12')
await mkdir(folder, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-webgl'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
const traversalFailures = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
// Intercept Vite's compiled module in this browser only, for exact endpoints
// (normal recovery keeps the car inside the road) and fixed-step test inputs.
await page.route('**/src/main.ts*', async route => {
  const response = await route.fetch()
  const original = await response.text()
  const body = original
    .replace('snapshot: () =>', 'sim, route, camera, sky, scene, renderer, updateCamera, updateVehicle, probeGround: (x, z) => environment.groundHeight(x, z), snapshot: () =>')
    .replace('updateCamera(dt);', 'if (!window.qaLockedCamera) updateCamera(dt);')
    .replace('accumulator += dt;', `accumulator += dt * ${rate};`)
    .replace('sim.step(input, fixedStep)', 'if (!window.freeze && !window.qaDone?.()) sim.step(window.pilot?.(sim) ?? input, fixedStep)')
  if (!body.includes('window.pilot') || (rate !== 1 && !body.includes(`accumulator += dt * ${rate}`))) {
    throw Error('The simulation QA interception must match the compiled fixed-step loop')
  }
  await route.fulfill({ response, body })
})
const save = (name, data) => writeFile(folder + '/' + name + '.json', JSON.stringify(data, null, 2))
try {
  await page.goto('http://127.0.0.1:' + port + '/')
  await page.waitForFunction(() => window.__driveDebug?.sim, null, { timeout: 90000 })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 90000 })
  const startup = await page.evaluate(() => performance.now())
  const routeLength = await page.evaluate(() => window.__driveDebug.route.length)
  await page.locator('#start').click()
  await page.keyboard.press('KeyH')
  if (matchM02) {
    const read = name => readFile(new URL(`../screenshots/m02/after/${name}.json`, import.meta.url), 'utf8').then(JSON.parse)
    const archive = [...await read('low-poses'), ...await read('low-extra')]
    await page.evaluate(() => { window.freeze = true })
    for (const station of [500, 2997]) {
      const pose = archive.find(p => p.s === station && p.mode === 0)
      const coordinates = await page.evaluate(async ({ s, position, rotation, fov }) => {
        const d = window.__driveDebug
        d.inspect(s)
        window.qaLockedCamera = true
        d.camera.position.fromArray(position)
        d.camera.quaternion.fromArray(rotation)
        d.camera.fov = fov
        d.camera.updateProjectionMatrix()
        d.sky.position.copy(d.camera.position)
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
        return { s, position: d.camera.position.toArray(), rotation: d.camera.quaternion.toArray(), fov: d.camera.fov }
      }, pose)
      if (JSON.stringify(coordinates) !== JSON.stringify({ s: station, position: pose.position, rotation: pose.rotation, fov: pose.fov })) {
        throw Error(`Archived pose did not match at ${station} m`)
      }
      await page.screenshot({ path: `${folder}/low-${station}-chase.jpg`, quality: 94 })
    }
    if (errors.length) throw Error(errors.join('\n'))
  }
  const runs = matchM02 ? [] : presets.split(',').flatMap(quality => directions.map((direction, index) => ({ quality, direction, index })))
  for (const { quality, direction, index } of runs) {
    await page.evaluate(q => {
      window.freeze = true
      const d = window.__driveDebug
      if (d.snapshot().quality !== q) d.setQuality(q)
    }, quality)
    await page.locator('#loading').waitFor({ state: 'hidden', timeout: 90000 })
    await page.waitForTimeout(1300)
    const poses = []
    const stops = task === 'capture' ? [500, 0, 1000, 1500, 2000, 2500, 3000, 280]
      : task === 'extra' ? [12, 585, 1100, 2420, 2477, 2850, 2997]
      : fullPass ? [direction > 0 ? 3 : routeLength - 3]
        : task === 'traverse' ? [3] : [Number(process.env.START || 420)]
    for (const s of stops) {
      for (const [mode, name] of ['chase', 'hood', 'driver'].entries()) {
        if (mode && (task !== 'capture' || s === 280)) continue
        const pose = await page.evaluate(async ({ s, mode, direction }) => {
          const d = window.__driveDebug
          d.inspect(s, mode, s === 280 ? -1 : direction)
          const { sim, route, camera } = d
          // The menu starts at 12 m. For a complete traversal use the same
          // three-metre bumper setback as the two simulation regression tests.
          if (s === 3) sim.recover(3, direction)
          if (s === 0 || s === 3000) {
            const p = route.sample(s)
            Object.assign(sim, route.at(s, sim.offset), { distance: s, grade: p.grade, yaw: p.heading })
          }
          if (s === 0 || s === 3 || s === 3000) {
            // Snap via the camera switch before the first animation frame.
            for (let i = 0; i < 3; ++i) dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
          }
          for (let i = 0; i < 4; ++i) await new Promise(requestAnimationFrame)
          return { s, mode, position: camera.position.toArray(), rotation: camera.quaternion.toArray(),
            fov: camera.fov, ...d.snapshot() }
        }, { s, mode, direction })
        poses.push(pose)
        if (pose.hudVisible || pose.quality !== quality || pose.camera !== mode || pose.distance !== s) {
          throw Error('Unexpected capture state ' + JSON.stringify(pose))
        }
        if (task === 'capture' || task === 'sample' || task === 'extra') {
          await page.screenshot({ path: folder + '/' + quality + '-' + s + '-' + name + '.jpg', quality: 94 })
        }
      }
    }
    console.log(quality, poses[0].renderer, poses[0].calls, poses[0].triangles)
    if (task === 'capture') await save(quality + '-poses', poses)
    if (task === 'extra') await save(quality + '-extra', poses)
    if (task === 'bench' || task === 'video' || task === 'traverse' || fullPass) {
      await page.waitForTimeout(1500)
      const data = await page.evaluate(async ({ seconds, video, traverse, fullPass, direction }) => {
        const d = window.__driveDebug
        const frames = []
        const samples = []
        const coverage = { checkedFrames: 0, missingDetail: 0, missingVehicleGround: 0, missingCameraGround: 0,
          firstMissingStation: null, minVehicleClearance: Infinity, minCameraClearance: Infinity }
        let steps = 0, maxOffset = 0, nextSample = 0
        let last, start
        const targetEnd = fullPass ? (direction > 0 ? d.route.length - 5 : 5) : 2995
        const reachedEnd = () => direction > 0 ? d.sim.distance >= targetEnd : d.sim.distance <= targetEnd
        window.qaDone = fullPass ? reachedEnd : undefined
        window.pilot = sim => {
          steps++
          maxOffset = Math.max(maxOffset, Math.abs(sim.offset))
          const v = sim.speed
          const target = sim.distance + (6 + v * 0.57) * direction
          const p = sim.route.at(target, 1.85 * direction)
          const angle = Math.atan2(p.x - sim.x, p.z - sim.z) - sim.yaw
          const turn = Math.atan(5.44 * Math.sin(angle) / Math.max(2, Math.hypot(p.x - sim.x, p.z - sim.z)))
          const delta = Math.max(traverse ? 7 : 0, Math.min(15, Math.sqrt(2.4 / Math.max(0.008, Math.abs(sim.route.sample(target).curvature))))) - v
          return { throttle: Math.max(0, delta * 0.6 + 0.12), brake: Math.max(0, -delta * 0.45),
            steer: turn * (1 + v * 0.082) / 0.61, handbrake: false }
        }
        if (video) {
          const recorder = new MediaRecorder(d.renderer.domElement.captureStream(30),
            { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 6000000 })
          const chunks = []
          recorder.ondataavailable = e => chunks.push(e.data)
          window.movie = new Promise(resolve => {
            recorder.onstop = () => {
              const reader = new FileReader()
              reader.onload = () => resolve(reader.result.split(',')[1])
              reader.readAsDataURL(new Blob(chunks))
            }
          })
          window.recorder = recorder
          recorder.start()
        }
        window.freeze = false
        const first = d.snapshot()
        do {
          const now = await new Promise(requestAnimationFrame)
          if (last) frames.push([+(now - last).toFixed(2), d.renderer.info.render.calls,
            d.renderer.info.render.triangles, +d.sim.distance.toFixed(2)])
          start ??= now
          if (fullPass) {
            const ground = d.probeGround(d.sim.x, d.sim.z)
            const cameraGround = d.probeGround(-d.camera.position.x, d.camera.position.z)
            coverage.checkedFrames++
            if (ground == null || cameraGround == null) {
              coverage.missingDetail++
              coverage.firstMissingStation ??= d.sim.distance
            }
            if (ground == null) coverage.missingVehicleGround++
            else coverage.minVehicleClearance = Math.min(coverage.minVehicleClearance, d.sim.y - ground)
            if (cameraGround == null) coverage.missingCameraGround++
            else coverage.minCameraClearance = Math.min(coverage.minCameraClearance, d.camera.position.y - cameraGround)
          }
          if (now - start >= nextSample) {
            samples.push({ ms: now - start, heap: performance.memory?.usedJSHeapSize, ...d.snapshot() })
            nextSample += 2000
          }
          last = now
        } while (last - start < seconds * 1000 && (!traverse || !reachedEnd()))
        window.freeze = true
        window.recorder?.stop()
        const times = frames.map(f => f[0]).sort((a, b) => b - a)
        const mean = a => a.reduce((sum, v) => sum + v, 0) / a.length
        const metric = i => Math.round(mean(frames.map(f => f[i])))
        const summary = { fps: 1000 / mean(times), low1: 1000 / mean(times.slice(0, Math.ceil(times.length / 100))),
          ms: mean(times), p50: times[Math.floor(times.length * 0.5)], p95: times[Math.floor(times.length * 0.05)],
          p99: times[Math.floor(times.length / 100)], worstMs: times[0], calls: metric(1), triangles: metric(2) }
        return { first, final: d.snapshot(), summary, frames, samples, steps, maxOffset, completed: reachedEnd(),
          ...(fullPass ? { coverage } : {}) }
      }, { seconds: Number(seconds), video: task === 'video', traverse: task === 'traverse' || fullPass, fullPass, direction })
      data.config = { browser: browser.version(), viewport: page.viewportSize(), preset: quality, startupMs: startup,
        warmupAfterInspectMs: 1500, direction, rate }
      if (task === 'video') await writeFile(folder + '/' + quality + '.webm', Buffer.from(await page.evaluate(() => window.movie), 'base64'))
      const contacts = data.final.collisions - data.first.collisions
      console.log(data.summary, data.final.distance, contacts, data.coverage ?? '')
      const suffix = fullPass ? `${direction < 0 ? '-south' : ''}${index > 1 ? '-repeat' : ''}` : ''
      await save(quality + '-' + task + suffix, data)
      if ((task === 'traverse' || fullPass) && (!data.completed || contacts || data.maxOffset >= 3.6)) {
        traversalFailures.push(`Traversal failed at ${data.final.distance.toFixed(2)} m, contacts ${contacts}, max offset ${data.maxOffset.toFixed(2)} m`)
      }
      if (fullPass && (data.coverage.missingDetail || data.coverage.minVehicleClearance <= 0.05 || data.coverage.minCameraClearance <= 0.5)) {
        traversalFailures.push(`Traversal coverage failed: ${JSON.stringify(data.coverage)}`)
      }
    }
    if (errors.length) throw Error(errors.join('\n'))
  }
  if (traversalFailures.length) throw Error(traversalFailures.join('\n'))
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
}
