// Check actual browser-decoded evidence, the viewer controls and the two camera logs.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const root = 'screenshots/m02'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const problems = []
page.on('pageerror', e => problems.push(e.message))
page.on('response', r => { if (r.status() >= 400) problems.push(r.url()) })
try {
  await page.goto('http://127.0.0.1:5173/' + root + '/index.html')
  let pairs = 0
  for (const quality of ['low', 'medium', 'high']) {
    const logs = await Promise.all(['before', 'after'].map(async folder =>
      JSON.parse(await readFile(root + '/' + folder + '/' + quality + '-poses.json', 'utf8'))))
    const [before, after] = logs
    assert.equal(before.length, 22)
    assert.equal(after.length, 22)
    await page.selectOption('#preset', { label: quality[0].toUpperCase() + quality.slice(1) })
    for (const s of [0, 500, 1000, 1500, 2000, 2500, 3000, 280]) {
      await page.selectOption('#stop', String(s))
      for (const [mode, name] of ['chase', 'hood', 'driver'].entries()) {
        if (s === 280 && mode) continue
        const file = [quality, s, name].join('-') + '.jpg'
        const [a, b] = logs.map(log => log.find(p => p.s === s && p.mode === mode))
        for (const p of [a, b]) {
          assert.ok(p && p.quality === quality && p.distance === s && p.camera === mode &&
            p.started && !p.hudVisible && p.speed === 0, file)
        }
        for (const field of ['fov', 'yaw', 'offset']) {
          assert.deepEqual(a[field], b[field], file + ' ' + field)
        }
        // Camera smoothing can leave a few units of floating-point roundoff.
        for (const field of ['position', 'rotation']) {
          assert.ok(a[field].every((v, i) => Math.abs(v - b[field][i]) < 1e-9), file + ' ' + field)
        }
        if (s !== 280) await page.selectOption('#view', { index: mode })
        const images = await page.locator('figure img').evaluateAll(elements =>
          Promise.all(elements.map(async el => {
            await el.decode()
            return [el.getAttribute('src'), el.naturalWidth, el.naturalHeight]
          })))
        assert.deepEqual(images, [['after/' + file, 1280, 720], ['before/' + file, 1280, 720]])
        pairs++
      }
    }
  }
  assert.deepEqual(problems, [])
  console.log(pairs, 'matching 1280x720 pairs, camera pose within 1e-9, identical FOV and vehicle pose')
} finally {
  await browser.close()
}
