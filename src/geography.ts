import {
  geographyMetadata, islandPolygon, lagoonPolygon, oceanBoundary,
} from './geography-data'

export { geographyMetadata }

export type WaterKind = 'land' | 'ocean' | 'lagoon'

interface PolygonIndex {
  points: Float64Array
  count: number
  minZ: number
  maxZ: number
  bucketSize: number
  buckets: number[][]
  segments: number[]
}

function makePolygonIndex(flat: readonly number[], withClosure = true): PolygonIndex {
  const count = flat.length / 2
  const points = Float64Array.from(flat)
  let minZ = Infinity
  let maxZ = -Infinity
  for (let i = 1; i < points.length; i += 2) {
    minZ = Math.min(minZ, points[i])
    maxZ = Math.max(maxZ, points[i])
  }
  const bucketSize = 64
  const bucketCount = Math.ceil((maxZ - minZ) / bucketSize) + 1
  const buckets: number[][] = Array.from({ length: bucketCount }, () => [])
  const segmentCount = withClosure ? count : count - 1
  const segments: number[] = []
  for (let i = 0; i < segmentCount; i++) {
    const j = (i + 1) % count
    const az = points[i * 2 + 1], bz = points[j * 2 + 1]
    const lo = Math.min(az, bz), hi = Math.max(az, bz)
    const b0 = Math.max(0, Math.floor((lo - minZ) / bucketSize) - 1)
    const b1 = Math.min(bucketCount - 1, Math.floor((hi - minZ) / bucketSize) + 1)
    segments.push(i)
    for (let b = b0; b <= b1; b++) buckets[b].push(i)
  }
  return { points, count, minZ, maxZ, bucketSize, buckets, segments }
}

function inside(index: PolygonIndex, x: number, z: number) {
  if (z < index.minZ || z > index.maxZ) return false
  const bucket = index.buckets[Math.floor((z - index.minZ) / index.bucketSize)]
  if (!bucket) return false
  const p = index.points
  let hit = false
  for (let k = 0; k < bucket.length; k++) {
    const i = bucket[k]
    const j = i + 1 === index.count ? 0 : i + 1
    const xi = p[i * 2], zi = p[i * 2 + 1]
    const xj = p[j * 2], zj = p[j * 2 + 1]
    if ((zi > z) !== (zj > z) && x < xi + (z - zi) * (xj - xi) / (zj - zi)) hit = !hit
  }
  return hit
}

// The open ocean polygon closes to the far east and south so general ray
// casting decides water membership on the real 2D coastline shape.
const oceanFlat: number[] = [...oceanBoundary, 30000, 26500, 30000, -5000]
const oceanIndex = makePolygonIndex(oceanFlat)
const lagoonIndex = makePolygonIndex(lagoonPolygon)
const islandIndex = makePolygonIndex(islandPolygon)

// Shoelace pre-check for the island, which is only used for distant scenery.
const islandBounds = (() => {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  for (let i = 0; i < islandPolygon.length; i += 2) {
    minX = Math.min(minX, islandPolygon[i]); maxX = Math.max(maxX, islandPolygon[i])
    minZ = Math.min(minZ, islandPolygon[i + 1]); maxZ = Math.max(maxZ, islandPolygon[i + 1])
  }
  return { minX, maxX, minZ, maxZ }
})()

export function waterKindAt(x: number, z: number): WaterKind {
  if (inside(lagoonIndex, x, z)) return 'lagoon'
  if (inside(oceanIndex, x, z)) return 'ocean'
  return 'land'
}

export function isLandAt(x: number, z: number) {
  return waterKindAt(x, z) === 'land'
}

// Authored M02 southern-bay shoreline (valid for the southern approach only).
// Used to place distant decorative skyline geometry on the land side.
export function southernAuthoredCoastX(z: number) {
  return 95 - 0.018 * z + 34 * Math.sin(z / 260)
}

export function isLagoonAt(x: number, z: number) {
  return inside(lagoonIndex, x, z)
}

export function isOceanAt(x: number, z: number) {
  return inside(oceanIndex, x, z)
}

export function isIslandAt(x: number, z: number) {
  if (x < islandBounds.minX || x > islandBounds.maxX || z < islandBounds.minZ || z > islandBounds.maxZ) return false
  return inside(islandIndex, x, z)
}

// Distance to the nearest coast or lagoon shoreline segment, capped at the
// search radius. Used for shoreline slopes and beaches, never for collision.
const SHORE_CELL = 128
const shoreCells = new Map<string, number[]>()
interface ShoreSegment { ax: number; az: number; bx: number; bz: number; dx: number; dz: number; length2: number }
const shoreSegments: ShoreSegment[] = []
function addShoreEdge(ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az
  const index = shoreSegments.push({ ax, az, bx, bz, dx, dz, length2: dx * dx + dz * dz || 1 }) - 1
  const x0 = Math.floor(Math.min(ax, bx) / SHORE_CELL), x1 = Math.floor(Math.max(ax, bx) / SHORE_CELL)
  const z0 = Math.floor(Math.min(az, bz) / SHORE_CELL), z1 = Math.floor(Math.max(az, bz) / SHORE_CELL)
  for (let cz = z0; cz <= z1; cz++) {
    for (let cx = x0; cx <= x1; cx++) {
      const key = cx + ',' + cz
      const list = shoreCells.get(key)
      if (list) list.push(index)
      else shoreCells.set(key, [index])
    }
  }
}
for (let i = 0; i + 3 < oceanBoundary.length; i += 2) {
  addShoreEdge(oceanBoundary[i], oceanBoundary[i + 1], oceanBoundary[i + 2], oceanBoundary[i + 3])
}
for (let i = 0; i < lagoonPolygon.length; i += 2) {
  const j = (i + 2) % lagoonPolygon.length
  addShoreEdge(lagoonPolygon[i], lagoonPolygon[i + 1], lagoonPolygon[j], lagoonPolygon[j + 1])
}

export const SHORE_DISTANCE_CAP = 384

export function shoreDistance(x: number, z: number) {
  const cx = Math.floor(x / SHORE_CELL), cz = Math.floor(z / SHORE_CELL)
  const local = Math.min(x - cx * SHORE_CELL, (cx + 1) * SHORE_CELL - x,
    z - cz * SHORE_CELL, (cz + 1) * SHORE_CELL - z)
  let best = SHORE_DISTANCE_CAP * SHORE_DISTANCE_CAP
  const maxRing = Math.ceil(SHORE_DISTANCE_CAP / SHORE_CELL)
  for (let ring = 0; ring <= maxRing; ring++) {
    for (let dz = -ring; dz <= ring; dz++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue
        const list = shoreCells.get((cx + dx) + ',' + (cz + dz))
        if (!list) continue
        for (let k = 0; k < list.length; k++) {
          const seg = shoreSegments[list[k]]
          const t = Math.max(0, Math.min(1, ((x - seg.ax) * seg.dx + (z - seg.az) * seg.dz) / seg.length2))
          const ex = x - seg.ax - seg.dx * t, ez = z - seg.az - seg.dz * t
          const d2 = ex * ex + ez * ez
          if (d2 < best) best = d2
        }
      }
    }
    const safe = local + ring * SHORE_CELL
    if (best <= safe * safe || ring === maxRing) break
  }
  return Math.min(SHORE_DISTANCE_CAP, Math.sqrt(best))
}

// Signed distance: positive inside water, negative on land.
export function signedShoreDistance(x: number, z: number) {
  const distance = shoreDistance(x, z)
  return waterKindAt(x, z) === 'land' ? -distance : distance
}
