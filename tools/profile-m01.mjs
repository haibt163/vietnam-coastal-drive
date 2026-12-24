// One change at a time to isolate the Medium bottleneck in 96687c0.
import { chromium } from '@playwright/test'
import { writeFile } from 'node:fs/promises'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-webgl'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.route('**/src/environment.ts*', async route => {
  const response = await route.fetch()
  const body = (await response.text())
    .replace('createTerrain(group, route, quality)', 'createTerrain(group, route, window.terrain ?? quality)')
    .replace('createVegetation(group, route, quality)', '(window.plants = createVegetation(group, route, window.forest ?? quality))')
  await route.fulfill({ response, body })
})
await page.route('**/src/main.ts*', async route => {
  const response = await route.fetch()
  const body = (await response.text()).replace('snapshot: () =>', 'renderer, snapshot: () =>')
  await route.fulfill({ response, body })
})
try {
  await page.goto('http://127.0.0.1:5174/')
  await page.waitForFunction(() => window.__driveDebug)
  const results = []
  for (const condition of ['low', 'medium', 'noShadows', 'noAlphaTest', 'farGeometry', 'lowForest', 'lowTerrain']) {
    const stats = await page.evaluate(async c => {
      const d = window.__driveDebug
      window.forest = c === 'lowForest' ? 'low' : undefined
      window.terrain = c === 'lowTerrain' ? 'low' : undefined
      if (c !== 'low') {
        if (c === 'lowForest' || c === 'lowTerrain') d.setQuality('low')
        d.setQuality('medium')
      }
      d.inspect(1500)
      d.renderer.shadowMap.enabled = !['low', 'noShadows'].includes(c)
      for (const b of window.plants.batches) {
        if (c === 'noAlphaTest' && b.mesh.material.alphaTest) {
          b.mesh.material = b.mesh.material.clone()
          b.mesh.material.alphaTest = 0
        }
        if (c === 'farGeometry' && b.mesh.material.alphaTest === 0 && b.nearMaterial.alphaTest > 0) {
          b.mesh.material = b.nearMaterial
        }
        if (c === 'farGeometry') b.mesh.geometry = b.far
      }
      await new Promise(r => setTimeout(r, 2400))
      const start = await new Promise(requestAnimationFrame)
      let n = 0, t
      do {
        t = await new Promise(requestAnimationFrame)
        n++
      } while (t - start < 6000)
      const { calls, triangles, renderer } = d.snapshot()
      return { condition: c, fps: n * 1000 / (t - start), calls, triangles, renderer }
    }, condition)
    console.log(stats)
    results.push(stats)
    await writeFile('screenshots/m02/before/profile.json', JSON.stringify(results, null, 2))
  }
} finally {
  await browser.close()
}
