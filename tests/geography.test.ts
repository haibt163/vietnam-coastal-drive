import test from 'node:test'
import assert from 'node:assert/strict'
import { Route, clamp } from '../src/route'
import { geographyMetadata, waterKindAt, shoreDistance } from '../src/geography'

const route = new Route()

function bruteNearest(x: number, z: number) {
  let best = Infinity
  let bestIndex = 0
  for (let i = 0; i < route.points.length - 1; i++) {
    const a = route.points[i], b = route.points[i + 1]
    const dx = b.x - a.x, dz = b.z - a.z
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
    const ex = x - a.x - dx * t, ez = z - a.z - dz * t
    const d2 = ex * ex + ez * ez
    if (d2 < best) { best = d2; bestIndex = i + t }
  }
  return Math.sqrt(best)
}

test('land, sea and lagoon follow the 2D coastline and lagoon geometry', () => {
  assert.match(geographyMetadata.licence, /ODbL/)
  assert.equal(waterKindAt(1000, 500), 'ocean', 'southern Đà Nẵng Bay east of the climb')
  assert.equal(waterKindAt(-7000, 13500), 'lagoon', 'Đầm Lập An lagoon')
  assert.equal(waterKindAt(-3000, 15000), 'ocean', 'northern Lăng Cô bay')
  assert.equal(waterKindAt(-6000, 8000), 'land', 'inland mountain ridge')
  assert.equal(waterKindAt(-50, 1200), 'land', 'southern climb foothill')
  // The centreline never requires a water override.
  for (let s = 0; s <= route.length; s += 10) {
    const p = route.sample(s)
    assert.equal(route.waterKind(p.x, p.z), 'land', `Road centre at ${s} m must be land`)
  }
  // The southern bay stays east of the 3 km climb, and the northern lagoon
  // sits west/south-west of the descent rather than east of it.
  assert.equal(waterKindAt(900, 1200), 'ocean')
  assert.equal(waterKindAt(-150, 1200), 'land')
  assert.equal(waterKindAt(-7000, 13500), 'lagoon')
  assert.equal(waterKindAt(-900, 11000), 'ocean', 'sea east of the northern descent')
})

test('terrain is below water in sea and lagoon, and above water under the road causeway', () => {
  for (const [x, z] of [[1000, 500], [-3000, 15000], [1200, 1800]] as const) {
    assert.ok(route.terrainHeight(x, z) < -0.12, `Sea bed must sit below water at ${x},${z}`)
  }
  for (const [x, z] of [[-7000, 13500], [-5600, 12600]] as const) {
    assert.ok(route.terrainHeight(x, z) < -0.12, `Lagoon bed must sit below water at ${x},${z}`)
  }
  // The final Lăng Cô approach passes over the mapped lagoon edge; the road
  // corridor must remain a dry causeway above the water datum.
  for (let s = 19300; s <= route.length - 5; s += 20) {
    for (const offset of [-5, -2, 0, 2, 4]) {
      const p = route.at(s, offset)
      const ground = route.terrainHeight(p.x, p.z)
      assert.ok(ground > 0.25, `Causeway terrain below water at ${s} m offset ${offset}: ${ground}`)
      assert.ok(ground < p.y - 0.07, `Causeway terrain intersects road at ${s} m offset ${offset}`)
    }
  }
})

test('full-route terrain clearance and nearest-road projection', () => {
  let checked = 0
  for (let s = 5; s <= route.length - 5; s += 20) {
    for (const offset of [-6, -4, -1.85, 0, 1.85, 4, route.rightEdge(s), route.rightEdge(s) + 1.1]) {
      const road = route.at(s, offset)
      const ground = route.terrainHeight(road.x, road.z)
      const shoulder = offset > route.rightEdge(s)
      assert.ok(ground < road.y - 0.015, `Terrain penetrates road at ${s} m offset ${offset}: ${road.y - ground}`)
      assert.ok(ground > road.y - (shoulder ? 0.68 : 0.55),
        `Excessive gap at ${s} m offset ${offset}: ${road.y - ground}`)
      checked++
    }
  }
  assert.ok(checked > 7000)
  // Hairpins and the northern loop: nearest projection agrees with a brute
  // force segment scan, including points that are not in a dense local cell.
  const probes: [number, number][] = []
  for (const [x, z] of [
    [430, 6768], [462, 6744], [470, 6740], [-1353, 8553], [-1395, 8600],
    [-3419, 11816], [-4526, 11562], [-1500, 8900], [1200, 2000], [-6000, 9000],
  ]) probes.push([x, z])
  for (const s of [9140, 9180, 9210, 9260, 13090, 13140, 13210, 17500, 18000, 19500]) {
    for (const offset of [-20, -4, 0, 4, 20, 80]) {
      const p = route.at(s, offset)
      probes.push([p.x, p.z])
    }
  }
  for (const [x, z] of probes) {
    const nearest = route.nearest(x, z)
    const exact = bruteNearest(x, z)
    const got = Math.hypot(x - nearest.point.x, z - nearest.point.z)
    assert.ok(Math.abs(got - exact) < 0.05, `Nearest-road mismatch at ${x},${z}: ${got} vs ${exact}`)
    assert.ok(shoreDistance(x, z) > 0)
  }
  // Points on the road branches keep their own branch at the hairpins.
  for (const s of [9140, 9260, 13090, 13200, 19000]) {
    const p = route.at(s, 0)
    const nearest = route.nearest(p.x, p.z)
    assert.ok(Math.abs(nearest.distance - s) < 0.08, `Hairpin nearest station drifted at ${s}: ${nearest.distance}`)
    assert.ok(Math.abs(nearest.offset) < 0.05)
  }
})

test('the Lăng Cô turnaround widens continuously and remains above the lagoon', () => {
  assert.equal(route.rightEdge(19685), 4)
  assert.equal(route.rightEdge(19745), 14)
  assert.equal(route.rightEdge(route.length), 14)
  const atRail = route.at(route.length, 9)
  const endProjection = route.nearest(atRail.x, atRail.z)
  assert.ok(Math.abs(endProjection.distance - route.length) < 0.01)
  assert.ok(Math.abs(endProjection.offset - 9) < 0.01, 'End projection must keep the cross-road offset')
  for (let s = 19685; s <= route.length; s += 1) {
    const width = route.rightEdge(s)
    assert.ok(Math.abs(route.rightEdge(s + 1) - width) < 0.27, `Turnaround taper jumps at ${s} m`)
    assert.ok(Math.abs(route.sample(s).curvature) * (width + 1.1) < 0.75,
      `Turnaround edge risks folding over the centreline at ${s} m`)
    for (const offset of [4, 0.5 * (width + 4), width, width + 1.1]) {
      const p = route.at(s, offset)
      const ground = route.terrainHeight(p.x, p.z)
      assert.ok(ground > 0.25 && ground < p.y - 0.015,
        `Turnaround loses water or pavement clearance at ${s} m offset ${offset}`)
      assert.ok(ground > p.y - 0.68, `Turnaround is unsupported at ${s} m offset ${offset}`)
    }
  }
})

test('terrain joins smoothly across stacked hairpin bends and the northern loop', () => {
  const scans: [number, number, number][] = [
    [9140, 9260, 1.5], [13090, 13200, 1.5], [18000, 18100, 1.2],
  ]
  for (const [s1, s2, limit] of scans) {
    const a = route.at(s1, 0), b = route.at(s2, 0)
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2
    const dx = b.x - a.x, dz = b.z - a.z
    const length = Math.hypot(dx, dz)
    const nx = dz / length, nz = -dx / length
    for (const direction of [0, 1]) {
      let previous: number | null = null
      let previousLand = false
      for (let d = -200; d <= 200; d += 0.5) {
        const x = direction === 0 ? mx + nx * d : a.x + dx * ((d + 200) / 400)
        const z = direction === 0 ? mz + nz * d : a.z + dz * ((d + 200) / 400)
        const height = route.terrainHeight(x, z)
        assert.ok(Number.isFinite(height))
        const land = route.waterKind(x, z) === 'land'
        if (previous !== null && land && previousLand) {
          assert.ok(Math.abs(height - previous) < limit,
            `Terrain step ${(height - previous).toFixed(2)} m over 0.5 m near ${s1}/${s2}`)
        }
        previous = height
        previousLand = land
      }
    }
  }
})

test('accepted first 3 km keeps its centreline, cross-sections and M02 terrain heights', () => {
  const golden: [number, number, number][] = [
    [-135.56, 459.19, 48.685],
    [89.75, 894.26, 19.061],
    [-187.43, 1316.78, 83.824],
    [-37.48, 1677.14, 126.557],
    [-304.81, 1958.6, 177.232],
    [-94.28, 2163.25, 115.001],
    [-94.12, 2258.58, 168.617],
  ]
  for (const [x, z, expected] of golden) {
    const actual = route.terrainHeight(x, z)
    assert.ok(Math.abs(actual - expected) < 0.08, `M02 terrain changed at ${x},${z}: ${actual} vs ${expected}`)
  }
  // Lookout widening is preserved through 3 km.
  assert.equal(route.rightEdge(2900), 9.5)
  assert.equal(route.rightEdge(3000), 9.5)
  assert.ok(Math.abs(route.rightEdge(3210) - 4) < 1e-9)
})
