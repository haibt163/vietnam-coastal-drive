import { test, expect, type Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'

interface Snapshot {
  speed: number
  distance: number
  offset: number
  yaw: number
  collisions: number
  camera: number
  quality: string
  started: boolean
  paused: boolean
  muted: boolean
  hudVisible: boolean
  cruise: number | null
  fps: number
  renderer: string
  calls: number
  triangles: number
  textures: number
  geometries: number
  audio: string
  cameraClearance: number
  cameraMountError: number
}

interface DebugAPI {
  snapshot(): Snapshot
  inspect(distance: number, mode?: number, direction?: number): void
  setQuality(quality: 'low' | 'medium' | 'high'): void
}

declare global {
  interface Window { __driveDebug: DebugAPI }
}

async function snapshot(page: Page) {
  return page.evaluate(() => window.__driveDebug.snapshot())
}

async function settle(page: Page) {
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 60000 })
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
}

async function openDrive(page: Page) {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('/')
  await page.waitForFunction(() => !!window.__driveDebug, undefined, { timeout: 120_000 })
  await expect(page.locator('#start')).toBeVisible()
  await settle(page)
  return errors
}

test('browser controls, simulation, quality and audio', async ({ page }) => {
  const errors = await openDrive(page)
  await page.getByRole('button', { name: 'Controls', exact: true }).first().click()
  await expect(page.locator('#controls')).toBeVisible()
  await page.locator('#close-controls').click()
  await page.locator('#start').click()
  await expect.poll(async () => (await snapshot(page)).audio, { timeout: 15_000 }).toBe('running')
  const initial = await snapshot(page)
  await page.keyboard.down('KeyW')
  await expect.poll(async () => (await snapshot(page)).speed, { timeout: 25_000 }).toBeGreaterThan(3)
  await page.keyboard.up('KeyW')
  expect((await snapshot(page)).distance).toBeGreaterThan(initial.distance + 1)
  await page.keyboard.press('KeyV')
  expect((await snapshot(page)).cruise).not.toBeNull()
  await page.keyboard.press('KeyC')
  await expect.poll(async () => (await snapshot(page)).camera).toBe(1)
  await page.keyboard.press('KeyC')
  await expect.poll(async () => (await snapshot(page)).camera).toBe(2)
  await page.keyboard.press('KeyC')
  await expect.poll(async () => (await snapshot(page)).camera).toBe(0)
  await page.keyboard.down('KeyS')
  await expect.poll(async () => (await snapshot(page)).speed, { timeout: 25_000 }).toBeLessThan(-0.7)
  await page.keyboard.up('KeyS')
  await page.keyboard.down('Space')
  await expect.poll(async () => Math.abs((await snapshot(page)).speed), { timeout: 10_000 }).toBeLessThan(0.25)
  await page.keyboard.up('Space')
  await page.keyboard.press('KeyR')
  expect((await snapshot(page)).speed).toBe(0)
  const yaw = (await snapshot(page)).yaw
  await page.keyboard.down('KeyW')
  await page.keyboard.down('KeyD')
  await expect.poll(async () => Math.abs((await snapshot(page)).yaw - yaw), { timeout: 25_000 }).toBeGreaterThan(0.09)
  await expect.poll(async () => (await snapshot(page)).collisions, { timeout: 30_000 }).toBeGreaterThan(0)
  await page.keyboard.up('KeyD')
  await page.keyboard.up('KeyW')
  await page.keyboard.press('KeyR')
  await page.keyboard.press('KeyH')
  await expect(page.locator('#hud')).toBeHidden()
  await page.keyboard.press('KeyH')
  await expect(page.locator('#hud')).toBeVisible()
  await page.keyboard.press('KeyM')
  expect((await snapshot(page)).muted).toBe(true)
  await page.keyboard.press('KeyM')
  expect((await snapshot(page)).muted).toBe(false)
  await page.keyboard.press('KeyF')
  await expect.poll(async () => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true)
  await page.keyboard.press('KeyF')
  await expect.poll(async () => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false)
  await page.keyboard.press('Escape')
  await expect(page.locator('#pause')).toBeVisible()
  await page.locator('#pause-settings').click()
  await expect(page.locator('#settings')).toBeVisible()
  for (const quality of ['medium', 'high', 'low'] as const) {
    await page.locator(`[data-quality="${quality}"]`).click()
    await expect.poll(async () => (await snapshot(page)).quality, { timeout: 45_000 }).toBe(quality)
    await settle(page)
  }
  await page.locator('#close-settings').click()
  await page.locator('#resume').click()
  expect((await snapshot(page)).paused).toBe(false)
  await page.evaluate(() => window.__driveDebug.inspect(2997))
  await expect(page.locator('#finish-notice')).toBeVisible()
  await page.keyboard.press('Escape')
  expect(errors).toEqual([])
})

test('capture visual QA evidence and render statistics', async ({ page }) => {
  const errors = await openDrive(page)
  const output = 'test-results/drive'
  await mkdir(output, { recursive: true })
  await page.screenshot({ path: `${output}/00-opening.png` })
  await page.locator('#start').click()
  await page.evaluate(() => window.__driveDebug.setQuality('medium'))
  for (const distance of [0, 500, 1000, 1500, 2000, 2500, 3000]) {
    await page.evaluate(distance => window.__driveDebug.inspect(distance), distance)
    await settle(page)
    await page.screenshot({ path: `${output}/route-${String(distance).padStart(4, '0')}m.png` })
  }
  await page.evaluate(() => window.__driveDebug.inspect(2850))
  await settle(page)
  await page.screenshot({ path: `${output}/lookout-approach.png` })
  await page.evaluate(() => window.__driveDebug.inspect(280, 0, -1))
  await settle(page)
  await page.screenshot({ path: `${output}/southbound-bay.png` })
  await page.evaluate(() => window.__driveDebug.inspect(1500, 1))
  await settle(page)
  await page.screenshot({ path: `${output}/hood.png` })
  await page.evaluate(() => window.__driveDebug.inspect(1500, 2))
  await settle(page)
  await page.screenshot({ path: `${output}/driver.png` })
  // Confirm cameras stay attached to the car while moving, too.
  await page.evaluate(() => window.__driveDebug.inspect(1000, 1))
  await page.keyboard.down('KeyW')
  await expect.poll(async () => (await snapshot(page)).speed, { timeout: 25_000 }).toBeGreaterThan(6)
  await expect.poll(async () => (await snapshot(page)).cameraMountError).toBeLessThan(0.01)
  await page.screenshot({ path: `${output}/hood-moving.png` })
  await page.keyboard.press('KeyC')
  await expect.poll(async () => (await snapshot(page)).cameraMountError).toBeLessThan(0.01)
  await page.screenshot({ path: `${output}/driver-moving.png` })
  await page.keyboard.up('KeyW')
  const measurements: Record<string, Snapshot[]> = {}
  for (const quality of ['low', 'medium', 'high'] as const) {
    await page.evaluate(quality => {
      window.__driveDebug.setQuality(quality)
      window.__driveDebug.inspect(1500)
    }, quality)
    await settle(page)
    await page.waitForTimeout(2000)
    measurements[quality] = []
    for (let i = 0; i < 3; i++) {
      await page.waitForTimeout(1200)
      measurements[quality].push(await snapshot(page))
    }
    await page.screenshot({ path: `${output}/quality-${quality}.png` })
  }
  await page.evaluate(() => {
    window.__driveDebug.setQuality('low')
    window.__driveDebug.inspect(1000)
  })
  await page.waitForTimeout(1800)
  measurements.lowMoving = []
  await page.keyboard.down('KeyW')
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(1300)
    measurements.lowMoving.push(await snapshot(page))
  }
  await page.keyboard.up('KeyW')
  expect(measurements.lowMoving[2].distance).toBeGreaterThan(1005)
  expect(measurements.lowMoving.every(sample => sample.cameraClearance > 0.5)).toBe(true)
  await page.screenshot({ path: `${output}/low-moving.png` })
  await writeFile(`${output}/render-statistics.json`, JSON.stringify(measurements, null, 2))
  console.log('Render statistics:', JSON.stringify(measurements))
  expect(errors).toEqual([])
})
