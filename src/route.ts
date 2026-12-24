import { CatmullRomCurve3, Vector3 } from 'three'

export interface RoutePoint {
  x: number
  y: number
  z: number
  heading: number
  grade: number
  curvature: number
}

export interface RoadLocation {
  distance: number
  offset: number
  point: RoutePoint
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
export const smoothstep = (a: number, b: number, value: number) => {
  const t = clamp((value - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

const controls = [
  [0, 0], [18, 130], [-25, 275], [-114, 403], [-147, 550],
  [-75, 690], [32, 800], [46, 947], [-28, 1100], [-159, 1232],
  [-232, 1365], [-211, 1472], [-106, 1533], [-9, 1610],
  [-21, 1735], [-136, 1799], [-278, 1828], [-334, 1850],
  [-350, 1890], [-305, 1934], [-168, 2070], [-150, 2220],
  [-60, 2320], [-15, 2350],
]

const cellSize = 40

export class Route {
  readonly length = 3000
  readonly step = 2
  readonly points: RoutePoint[] = []
  private readonly cells = new Map<string, number[]>()

  constructor() {
    const curve = new CatmullRomCurve3(controls.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal')
    curve.arcLengthDivisions = 6000
    curve.updateArcLengths()
    const scale = this.length / curve.getLength()
    const count = Math.round(this.length / this.step)
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const p = curve.getPointAt(t)
      const tangent = curve.getTangentAt(t)
      const s = i * this.step
      this.points.push({
        x: p.x * scale, z: p.z * scale, y: this.elevation(s),
        heading: Math.atan2(tangent.x, tangent.z),
        grade: (this.elevation(s + 1) - this.elevation(s - 1)) / 2,
        curvature: 0,
      })
    }
    for (let i = 0; i < this.points.length; i++) {
      const before = this.points[Math.max(0, i - 1)]
      const after = this.points[Math.min(count, i + 1)]
      this.points[i].curvature = wrapAngle(after.heading - before.heading) / (i === 0 || i === count ? this.step : this.step * 2)
      if (i === count) break
      const p = this.points[i]
      for (let cx = Math.floor((p.x - 104) / cellSize); cx <= Math.floor((p.x + 104) / cellSize); cx++) {
        for (let cz = Math.floor((p.z - 104) / cellSize); cz <= Math.floor((p.z + 104) / cellSize); cz++) {
          const key = `${cx},${cz}`
          const values = this.cells.get(key)
          if (values) values.push(i)
          else this.cells.set(key, [i])
        }
      }
    }
  }

  private elevation(s: number) {
    return 16 + 0.053 * s + 6 * Math.sin(s / 440) + 3.5 * Math.sin(s / 175)
  }

  sample(distance: number): RoutePoint {
    const index = clamp(distance, 0, this.length) / this.step
    const a = this.points[Math.floor(index)]
    const b = this.points[Math.min(this.points.length - 1, Math.floor(index) + 1)]
    const t = index % 1
    return {
      x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: lerp(a.y, b.y, t),
      heading: a.heading + wrapAngle(b.heading - a.heading) * t,
      grade: lerp(a.grade, b.grade, t), curvature: lerp(a.curvature, b.curvature, t),
    }
  }

  rightEdge(s: number) {
    return 4.0 + 5.5 * smoothstep(2835, 2895, s)
  }

  at(distance: number, offset = 0): Vector3 {
    const point = this.sample(distance)
    return new Vector3(
      point.x + Math.cos(point.heading) * offset,
      point.y + 0.04 - Math.abs(offset) * 0.01,
      point.z - Math.sin(point.heading) * offset,
    )
  }

  nearest(x: number, z: number): RoadLocation {
    return this.findNearest(x, z, this.cells.get(`${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`))
  }

  private findNearest(x: number, z: number, candidates?: number[]): RoadLocation {
    let best = Infinity
    let bestIndex = 0
    const count = candidates?.length ?? this.points.length - 1
    for (let j = 0; j < count; j++) {
      const i = candidates ? candidates[j] : j
      const a = this.points[i]
      const b = this.points[i + 1]
      const dx = b.x - a.x
      const dz = b.z - a.z
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
      const ex = x - a.x - dx * t
      const ez = z - a.z - dz * t
      const distanceSquared = ex * ex + ez * ez
      if (distanceSquared < best) {
        best = distanceSquared
        bestIndex = i + t
      }
    }
    const distance = bestIndex * this.step
    const point = this.sample(distance)
    const offset = (x - point.x) * Math.cos(point.heading) - (z - point.z) * Math.sin(point.heading)
    return { distance, offset, point }
  }

  coastX(z: number): number {
    const point = this.atNorthing(z)
    return Math.max(95 - 0.018 * z + 34 * Math.sin(z / 260), point.x + 48)
  }

  private atNorthing(z: number) {
    const points = this.points
    let lo = 0
    let hi = points.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (points[mid].z < z) lo = mid
      else hi = mid
    }
    const a = points[lo]
    const b = points[hi]
    const t = clamp((z - a.z) / Math.max(0.01, b.z - a.z), 0, 1)
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }
  }

  terrainHeight(x: number, z: number): number {
    const crossSection = this.atNorthing(z)
    const coast = Math.max(95 - 0.018 * z + 34 * Math.sin(z / 260), crossSection.x + 48)
    const detail = 3.3 * Math.sin(x / 42 + z / 57) + 1.7 * Math.sin(z / 21 - x / 29)
    const upland = Math.max(0, crossSection.x - x)
    const seaFraction = clamp((x - crossSection.x) / (coast - crossSection.x), 0, 1)
    // The final turnout sits on a natural spur. Terrain beyond the rail
    // descends towards the bay so the lookout overlooks the sea.
    const end = this.points[this.points.length - 1]
    const endForward = (x - end.x) * Math.sin(end.heading) + (z - end.z) * Math.cos(end.heading)
    const endSide = (x - end.x) * Math.cos(end.heading) - (z - end.z) * Math.sin(end.heading)
    const endDescent = Math.min(crossSection.y * 0.84, Math.max(0, endForward - 4) * 1.42)
      * smoothstep(4, 11, endForward) * (1 - smoothstep(32, 155, Math.abs(endSide)))
      * smoothstep(end.z - 105, end.z - 18, z)
    const baseHeight = crossSection.y * (1 - 0.88 * smoothstep(0, -550, z)) - endDescent
    // Warped, interlocking spurs descend towards the sea, with narrower
    // drainage gullies incised along their folds. Keep broad relief well
    // outside the graded road corridor.
    const ridge = 0.38 + 0.15 * Math.sin(z / 220 + x / 420)
      + 0.09 * Math.sin(z / 85 - x / 130)
    const fold = z / 57 + x / 160 + 1.25 * Math.sin(z / 210 - x / 130)
    const ravine = 23 * Math.pow(Math.max(0, Math.cos(fold)), 6)
      + 9 * Math.pow(Math.max(0, Math.cos(z / 27 + x / 115 + Math.sin(z / 93))), 5)
    const roughness = 2.2 * Math.sin(x / 9 + z / 13)
      + 1.1 * Math.sin(x / 3.7 - z / 6.1 + Math.sin(z / 12))
    const hillHeight = baseHeight + upland * ridge
      + 55 * Math.sin(upland / 195) * smoothstep(12, 155, upland)
      + detail * smoothstep(12, 48, upland)
      + 30 * Math.sin(z / 260 + x / 175) * smoothstep(65, 270, upland)
      + (roughness - ravine) * smoothstep(24, 140, upland)
    const slopeHeight = Math.max(baseHeight * 0.14 * (1 - seaFraction),
      baseHeight * (1 - Math.pow(seaFraction, 0.9))
      + (detail * 0.45 + roughness * 0.8 - ravine * 0.19) * Math.sin(seaFraction * Math.PI))
    const natural = x > coast ? Math.max(-32, (coast - x) * 0.16)
      : x < crossSection.x ? hillHeight : slopeHeight
    const candidates = this.cells.get(`${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`)
    if (!candidates) return natural
    const location = this.findNearest(x, z, candidates)
    const { point, offset, distance } = location
    const radius = Math.hypot(x - point.x, z - point.z)
    const edge = offset > 0 ? this.rightEdge(distance) + 1.6 : 6.6
    const beyond = Math.max(0, Math.abs(offset) - edge)
    const seawardSlope = clamp(point.y / Math.max(35, this.coastX(point.z) - point.x)
      / Math.max(0.48, Math.cos(point.heading)), 0.12, 1.3)
    // Roadside cuts are interrupted by spurs of exposed weathered rock.
    // Relief starts beyond the drainage/shoulder, leaving the pavement
    // cross-section and the existing retaining-wall footprint intact.
    const cutPatch = Math.max(
      smoothstep(400, 470, distance) * (1 - smoothstep(580, 690, distance)),
      smoothstep(960, 1040, distance) * (1 - smoothstep(1170, 1240, distance)),
      smoothstep(1410, 1480, distance) * (1 - smoothstep(1630, 1760, distance)),
      smoothstep(2180, 2280, distance) * (1 - smoothstep(2420, 2520, distance)),
    );
    const cutToe = 3.1 + 1.15 * Math.sin(distance / 14) + 0.50 * Math.sin(distance / 4.7)
    const fractures = 1.55 * Math.sin(distance / 5.8 + beyond / 4.7 + Math.sin(distance / 13))
      + 0.84 * Math.sin(distance / 2.3 - beyond / 2.8)
    const cutHeight = offset < 0
      ? cutPatch * (6.5 + 2.5 * Math.sin(distance / 19) + Math.sin(distance / 6.4) + fractures)
        * smoothstep(cutToe, cutToe + 4.7 + 2.0 * Math.sin(distance / 11) ** 2, beyond)
        * (1 - 0.70 * smoothstep(9, 27, beyond))
      : 0
    const drainClearance = offset < 0
      ? 0.24 * smoothstep(4.15, 5.40, -offset) * (1 - smoothstep(6.3, 8.5, -offset))
      : 0
    const lookoutDrop = distance >= this.length - 0.1 ? endDescent : 0
    const local = point.y - 0.24 + beyond * (offset > 0 ? -seawardSlope : 0.65)
      + detail * smoothstep(7, 28, beyond) * 0.25
      + cutHeight + roughness * smoothstep(4, 21, beyond) * (offset < 0 ? 0.8 : 0.4)
      - drainClearance - lookoutDrop
    return lerp(local, natural, smoothstep(edge + 5, 72, radius))
  }
}
