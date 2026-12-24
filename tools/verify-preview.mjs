// Run after npm.cmd run build. The analyser observes the existing game mixer.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { chromium } from '@playwright/test'

const server = await preview({ preview: { host: '127.0.0.1', port: 4173, strictPort: true } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-webgl'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  const assets = new Set()
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('response', r => {
    if (r.status() >= 400 || !r.url().startsWith('http://127.0.0.1:4173/')) errors.push(r.url())
    if (/\.(webp|jpg)$/.test(r.url())) assets.add(r.url())
  })
  await page.addInitScript(() => {
    const connect = DynamicsCompressorNode.prototype.connect
    DynamicsCompressorNode.prototype.connect = function (...args) {
      const meter = this.context.createAnalyser()
      connect.call(this, meter)
      window.readRms = () => {
        const signal = new Float32Array(meter.fftSize)
        meter.getFloatTimeDomainData(signal)
        return Math.sqrt(signal.reduce((v, s) => v + s * s, 0) / signal.length)
      }
      return connect.apply(this, args)
    }
  })
  await page.goto('http://127.0.0.1:4173/', { timeout: 90000 })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 90000 })
  assert.equal(await page.evaluate(() => '__driveDebug' in window), false)
  await page.locator('#start').click()
  await page.keyboard.down('KeyW')
  await page.waitForFunction(() => window.readRms?.() > 0.001)
  await page.waitForTimeout(1400)
  const running = await page.evaluate(() => window.readRms())
  await page.keyboard.up('KeyW')
  await page.keyboard.press('KeyM')
  await page.waitForFunction(() => window.readRms() < 0.00001)
  const muted = await page.evaluate(() => window.readRms())
  await page.keyboard.press('KeyM')
  await page.waitForFunction(() => window.readRms() > 0.001)
  const resumed = await page.evaluate(() => window.readRms())
  console.log({ browser: browser.version(), assets: assets.size, running, muted, resumed, errors })
  assert.deepEqual(errors, [])
  assert.equal(assets.size, 15)
  assert.ok(running > 0.001)
} finally {
  await browser?.close()
  await server.close()
}
