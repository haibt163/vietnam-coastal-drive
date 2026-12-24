import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', response => { if (response.status() >= 400) errors.push(response.url()) })
  await page.goto('http://127.0.0.1:5173/screenshots/m03/')
  const choices = page.locator('#checkpoint option')
  const count = await choices.count()
  assert.ok(count >= 30)
  let comparisons = 0
  const dimensions = locator => locator.evaluate(async img => {
    await img.decode()
    return [img.naturalWidth, img.naturalHeight]
  })
  for (let index = 0; index < count; index++) {
    await page.selectOption('#checkpoint', { index })
    assert.deepEqual(await dimensions(page.locator('#after')), [1280, 720])
    if (await page.locator('#comparison').isVisible()) {
      await page.locator('#compare').check()
      assert.deepEqual(await dimensions(page.locator('#before')), [1280, 720])
      assert.ok(await page.locator('#split').isVisible())
      await page.locator('#compare').uncheck()
      comparisons++
    }
  }
  assert.equal(comparisons, 2)
  for (const filename of ['summit.webm', 'lagoon.webm']) {
    const video = await page.evaluate(async filename => {
      const player = document.createElement('video')
      player.src = filename
      await new Promise((resolve, reject) => {
        player.onloadeddata = resolve
        player.onerror = reject
      })
      return [player.videoWidth, player.videoHeight, player.duration]
    }, filename)
    assert.deepEqual(video.slice(0, 2), [1280, 720])
    assert.ok(Number.isFinite(video[2]) && video[2] > 10, `${filename} duration`)
  }
  assert.deepEqual(errors, [])
  console.log(`${count} decoded route views, ${comparisons} comparison pairs and two playable clips`)
} finally {
  await browser.close()
}
