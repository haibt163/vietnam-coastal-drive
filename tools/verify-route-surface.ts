import assert from 'node:assert/strict'
import { Group } from 'three'
import { createTerrain } from '../src/environment/terrain'
import { Route } from '../src/route'

const route = new Route()
for (const quality of ['low', 'medium', 'high'] as const) {
  const start = performance.now()
  const terrain = createTerrain(new Group(), route, quality)
  let samples = 0
  let minClearance = Infinity
  let maxClearance = -Infinity
  let peakDetail = 0
  let peakFar = 0
  try {
    for (let station = 0; station <= route.length; station += 2) {
      if (station % 100 === 0) {
        terrain.flush(route.at(station))
        const stats = terrain.stats()
        peakDetail = Math.max(peakDetail, stats.detail)
        peakFar = Math.max(peakFar, stats.far)
      }
      for (const offset of [-4, -1.85, 0, 1.85, 4, route.rightEdge(station)]) {
        const road = route.at(station, offset)
        const clearance = road.y - terrain.surface.height(road.x, road.z, NaN)
        assert.ok(Number.isFinite(clearance), `${quality}: missing terrain at ${station} m, offset ${offset}`)
        assert.ok(clearance > 0.015 && clearance < 0.72, `${quality}: ${clearance} m clearance at ${station} m, offset ${offset}`)
        minClearance = Math.min(minClearance, clearance)
        maxClearance = Math.max(maxClearance, clearance)
        samples++
      }
    }
  } finally {
    terrain.dispose()
  }
  console.log(JSON.stringify({ quality, samples, minClearance, maxClearance, peakDetail, peakFar,
    elapsedMs: Math.round(performance.now() - start) }))
}
