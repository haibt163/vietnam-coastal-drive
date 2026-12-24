// Regenerates src/geography-data.ts from the checked-in OSM research extracts.
// Source data: OpenStreetMap contributors, ODbL 1.0 (research-coast-water.json),
// and the extension control fit in research-extension-final.json.
import { readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = name => JSON.parse(readFileSync(new URL(name, root), 'utf8'))

// Affine fit from OSM lon/lat to the game's logical x/z metres. The extension
// control rows pair each game-space route sample with its OSM coordinate.
// An affine transform is required: a pure similarity fit leaves up to 114 m
// residual because the surveyed extension fit carries scale and shear.
const controls = read('research-extension-final.json')
const LON0 = 108.12, LAT0 = 16.19, UNIT = 100000
let sxx = 0, sxv = 0, svv = 0, su = 0, sv = 0
let bx0 = 0, bx1 = 0, bx2 = 0, bz0 = 0, bz1 = 0, bz2 = 0
for (const [x, z, lat, lon] of controls) {
  const u = (lon - LON0) * UNIT, v = (lat - LAT0) * UNIT
  sxx += u * u; sxv += u * v; svv += v * v; su += u; sv += v
  bx0 += u * x; bx1 += v * x; bx2 += x
  bz0 += u * z; bz1 += v * z; bz2 += z
}
const n = controls.length
function solve3(A, rhs) {
  const aug = A.map((row, i) => [...row, rhs[i]])
  for (let i = 0; i < 3; i++) {
    let pivot = i
    for (let k = i + 1; k < 3; k++) if (Math.abs(aug[k][i]) > Math.abs(aug[pivot][i])) pivot = k
    ;[aug[i], aug[pivot]] = [aug[pivot], aug[i]]
    const d = aug[i][i]
    for (let j = i; j < 4; j++) aug[i][j] /= d
    for (let k = 0; k < 3; k++) {
      if (k === i) continue
      const factor = aug[k][i]
      for (let j = i; j < 4; j++) aug[k][j] -= factor * aug[i][j]
    }
  }
  return aug.map(row => row[3])
}
const normal = [[sxx, sxv, su], [sxv, svv, sv], [su, sv, n]]
const ax = solve3(normal, [bx0, bx1, bx2])
const az = solve3(normal, [bz0, bz1, bz2])
const toGame = (lat, lon) => {
  const u = (lon - LON0) * UNIT, v = (lat - LAT0) * UNIT
  return [ax[0] * u + ax[1] * v + ax[2], az[0] * u + az[1] * v + az[2]]
}
let residual = 0, maxResidual = 0
for (const [x, z, lat, lon] of controls) {
  const p = toGame(lat, lon)
  const e = Math.hypot(p[0] - x, p[1] - z)
  residual += e
  maxResidual = Math.max(maxResidual, e)
}
residual /= controls.length

const osm = read('research-coast-water.json').elements
const coastIds = [479491774, 1185556453, 139984141]
const mappedCoast = []
for (const id of coastIds) {
  const element = osm.find(item => item.id === id)
  if (!element?.geometry) throw new Error(`Missing OSM coastline way ${id}`)
  const points = element.geometry.map(point => toGame(point.lat, point.lon))
  if (mappedCoast.length) {
    const prev = mappedCoast[mappedCoast.length - 1]
    if (Math.hypot(prev[0] - points[0][0], prev[1] - points[0][1]) > 3) {
      throw new Error(`Coastline way ${id} does not join the previous way`)
    }
    points.shift()
  }
  mappedCoast.push(...points)
}

function rdp(points, tolerance) {
  if (points.length <= 2) return points.slice()
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]
  const tol2 = tolerance * tolerance
  while (stack.length) {
    const [first, last] = stack.pop()
    const [ax0, az0] = points[first], [bx, bz] = points[last]
    const dx = bx - ax0, dz = bz - az0, len = dx * dx + dz * dz || 1
    let worst = -1, worstIndex = -1
    for (let i = first + 1; i < last; i++) {
      const [px, pz] = points[i]
      const t = Math.max(0, Math.min(1, ((px - ax0) * dx + (pz - az0) * dz) / len))
      const d2 = (px - ax0 - dx * t) ** 2 + (pz - az0 - dz * t) ** 2
      if (d2 > worst) { worst = d2; worstIndex = i }
    }
    if (worst > tol2) {
      keep[worstIndex] = 1
      stack.push([first, worstIndex], [worstIndex, last])
    }
  }
  return points.filter((_, i) => keep[i])
}

// The accepted M02 southern bay coast is preserved for the first 3 km. It
// joins the real OSM coastline near z = 3.74 km, keeping the road on land.
// In the blend section the M02 max(coast, ridge + 48 m) safety rule is kept
// and widened slightly so the extension bend stays clear of the water.
const acceptedCoastX = z => 95 - 0.018 * z + 34 * Math.sin(z / 260)
function ridgeXAtZ(z) {
  let best = controls[0], bestError = Infinity
  for (const row of controls) {
    const error = Math.abs(row[1] - z)
    if (error < bestError) { bestError = error; best = row }
  }
  if (bestError > 120) return -Infinity
  // Look at nearby rows and take the easternmost road branch at this z.
  let east = best[0]
  for (const row of controls) if (Math.abs(row[1] - z) < 45) east = Math.max(east, row[0])
  return east
}
const authoredCoast = z => Math.max(acceptedCoastX(z), ridgeXAtZ(z) + 56)
const spliceIndex = 84
const splice = mappedCoast[spliceIndex]
const boundary = []
const Z_START = -5000
const authEndZ = 2950
for (let z = Z_START; z <= authEndZ; z += 25) boundary.push([authoredCoast(z), z])
const bridgeStart = [authoredCoast(authEndZ), authEndZ]
for (let step = 1; step <= 24; step++) {
  const t = step / 24
  const s = t * t * (3 - 2 * t)
  const z = bridgeStart[1] + (splice[1] - bridgeStart[1]) * t
  const x = bridgeStart[0] + (splice[0] - bridgeStart[0]) * s
  boundary.push([x, z])
}
const realCoast = rdp(mappedCoast.slice(spliceIndex), 3.5)
boundary.push(...realCoast.slice(1))

const lagoonElement = osm.find(item => item.id === 139993850)
if (!lagoonElement?.geometry) throw new Error('Missing Đầm Lập An lagoon polygon')
const lagoonRaw = lagoonElement.geometry.map(point => toGame(point.lat, point.lon))
if (Math.hypot(lagoonRaw[0][0] - lagoonRaw.at(-1)[0], lagoonRaw[0][1] - lagoonRaw.at(-1)[1]) < 1) lagoonRaw.pop()
const lagoon = rdp([...lagoonRaw, lagoonRaw[0]], 5).slice(0, -1)

const islandElement = osm.find(item => item.id === 118908747)
const islandRaw = islandElement.geometry.map(point => toGame(point.lat, point.lon))
if (Math.hypot(islandRaw[0][0] - islandRaw.at(-1)[0], islandRaw[0][1] - islandRaw.at(-1)[1]) < 1) islandRaw.pop()
const island = rdp([...islandRaw, islandRaw[0]], 16).slice(0, -1)

const flat = points => points.flatMap(([x, z]) => [Number(x.toFixed(2)), Number(z.toFixed(2))])
function formatArray(name, values) {
  const lines = []
  for (let i = 0; i < values.length; i += 12) lines.push('  ' + values.slice(i, i + 12).join(', ') + ',')
  return `export const ${name}: readonly number[] = [\n${lines.join('\n')}\n]\n`
}

const out = `// Generated by tools/build-geography.mjs. Do not edit by hand.
// Map geometry derived from OpenStreetMap data (© OpenStreetMap contributors,
// ODbL 1.0) and the accepted M02 authored southern coast.
// Coordinate fit: affine transform fitted to the extension control points;
// mean control residual ${residual.toFixed(3)} m, maximum ${maxResidual.toFixed(3)} m.
// Not surveyed accuracy.

export const geographyMetadata = {
  source: 'OpenStreetMap coastline ways 479491774, 1185556453, 139984141; Đầm Lập An way 139993850; Hòn Sơn Chà way 118908747',
  licence: 'ODbL 1.0 — © OpenStreetMap contributors',
  fitMeanResidualMetres: ${residual.toFixed(3)},
  fitMaxResidualMetres: ${maxResidual.toFixed(3)},
  southernAuthoredCoastUntilZ: ${authEndZ},
  lagoonAreaCompromise: 'The road corridor through the lagoon edge is retained as a causeway; shoreline coordinates inherit the route-fit residual.',
} as const

// Open polyline from south to north; water lies to the right/east of it.
${formatArray('oceanBoundary', flat(boundary))}
// Closed outline (the last point implicitly joins the first).
${formatArray('lagoonPolygon', flat(lagoon))}
${formatArray('islandPolygon', flat(island))}
`
writeFileSync(new URL('src/geography-data.ts', root), out)
console.log({
  fit: { ax, az, meanResidual: Number(residual.toFixed(3)), maxResidual: Number(maxResidual.toFixed(3)) },
  boundary: boundary.length, lagoon: lagoon.length, island: island.length,
  lagoonKm: (lagoonRaw.reduce((sum, p, i) => {
    const q = lagoonRaw[(i + 1) % lagoonRaw.length]
    return sum + Math.hypot(q[0] - p[0], q[1] - p[1])
  }, 0) / 1000).toFixed(2),
})
