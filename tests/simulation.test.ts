import test from 'node:test'
import assert from 'node:assert/strict'
import { Route, clamp, wrapAngle } from '../src/route'
import { Simulation, idleInput } from '../src/simulation'

const route = new Route()
const dt = 1 / 60
const run = (sim: Simulation, seconds: number, input = idleInput) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) sim.step(input, dt)
}

test('route has continuous full-pass alignment, manageable grades and no intersecting sections', () => {
  let length = 0
  let maxGrade = 0
  let maxCurvature = 0
  let maxHeadingStep = 0
  for (let i = 1; i < route.points.length; i++) {
    const a = route.points[i - 1]
    const b = route.points[i]
    const step = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
    assert.ok(step > 1.94 && step < 2.08)
    length += step
    maxGrade = Math.max(maxGrade, Math.abs(b.grade))
    maxCurvature = Math.max(maxCurvature, Math.abs(b.curvature))
    maxHeadingStep = Math.max(maxHeadingStep, Math.abs(wrapAngle(b.heading - a.heading)))
  }
  assert.ok(route.length > 19800 && route.length < 19900)
  assert.ok(Math.abs(length - route.length) < 40, `3D length ${length} differs from station length ${route.length}`)
  assert.ok(maxGrade < 0.10)
  // The surveyed alignment tightens to a 9 m hairpin, so allow 0.115 m^-1.
  assert.ok(maxCurvature < 0.115, `unexpected minimum radius ${1 / maxCurvature}`)
  assert.ok(maxHeadingStep < 0.24)
  for (let i = 0; i < route.points.length; i += 5) {
    for (let j = i + 25; j < route.points.length; j += 5) {
      const a = route.points[i]
      const b = route.points[j]
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 12, `Road overlaps near ${i * 2} m and ${j * 2} m`)
    }
  }
  console.log({ length: route.length, surfaceLength: length, maxGrade, minimumCurveRadius: 1 / maxCurvature })
})

test('route coordinates, nearest projection and terrain clearance agree', () => {
  for (let s = 5; s <= route.length - 5; s += 7) {
    const centre = route.at(s, 0)
    const centreNearest = route.nearest(centre.x, centre.z)
    assert.ok(Math.abs(centreNearest.distance - s) < 0.08)
    assert.ok(Math.abs(centreNearest.offset) < 0.05)
    assert.ok(route.terrainHeight(centre.x, centre.z) < centre.y - 0.07)
    for (const offset of [-3.9, -1.85, 1.85, 3.9]) {
      const p = route.at(s, offset)
      const nearest = route.nearest(p.x, p.z)
      // At the 9 m hairpins an offset point can project onto the adjacent
      // segment; it must still stay on the same road section and lane side.
      assert.ok(Math.abs(nearest.distance - s) < 1.5)
      assert.ok(Math.abs(nearest.offset - offset) < 0.25)
      assert.ok(route.terrainHeight(p.x, p.z) < p.y - 0.07)
    }
  }
})

test('acceleration, progressive braking, reverse, steering, handbrake and recovery', () => {
  const sim = new Simulation(route)
  run(sim, 2, { ...idleInput, throttle: 1 })
  assert.ok(sim.speed > 4 && sim.distance > 12)
  const initial = sim.speed
  run(sim, 0.35, { ...idleInput, brake: 1 })
  assert.ok(sim.speed < initial && sim.speed > 0 && sim.braking)
  run(sim, 4, { ...idleInput, brake: 1 })
  assert.ok(sim.speed < -1)
  run(sim, 2, { ...idleInput, handbrake: true })
  assert.ok(Math.abs(sim.speed) < 0.1)
  sim.recover(100)
  const heading = sim.yaw
  run(sim, 0.9, { ...idleInput, throttle: 1, steer: 1 })
  assert.ok(wrapAngle(sim.yaw - heading) > 0.05)
  run(sim, 0.6)
  assert.ok(Math.abs(sim.steer) < 0.05)
  sim.recover()
  assert.equal(sim.speed, 0)
  assert.equal(sim.offset, 1.85)
})

test('barrier prevents leaving the road and slows the vehicle', () => {
  const sim = new Simulation(route)
  run(sim, 4, { ...idleInput, throttle: 1, steer: 1 })
  assert.ok(sim.collisions > 0)
  assert.ok(sim.offset <= route.rightEdge(sim.distance) + 0.01)
  assert.ok(sim.speed < 4)
})

test('cruise control maintains speed and disengages with braking', () => {
  const sim = new Simulation(route)
  run(sim, 1.6, { ...idleInput, throttle: 1 })
  sim.toggleCruise()
  assert.notEqual(sim.cruise, null)
  const target = sim.speed
  run(sim, 1.4)
  assert.ok(Math.abs(sim.speed - target) < 1.1)
  sim.step({ ...idleInput, brake: 0.3 }, dt)
  assert.equal(sim.cruise, null)
})

// Pure-pursuit guidance supplies only throttle, brake and steering inputs.
// Every metre is traversed by Simulation.step, with no checkpoint relocation.
function traverse(direction: 1 | -1) {
  const sim = new Simulation(route)
  sim.recover(direction === 1 ? 3 : route.length - 3, direction)
  let seconds = 0
  let maxOffset = 0
  let travelled = 0
  for (let i = 0; i < 60 * 2400; i++) {
    const speed = Math.max(0, sim.speed)
    const lookAhead = 6 + speed * 0.57
    const targetDistance = clamp(sim.distance + lookAhead * direction, 0, route.length)
    const target = route.at(targetDistance, 1.85 * direction)
    const angle = wrapAngle(Math.atan2(target.x - sim.x, target.z - sim.z) - sim.yaw)
    const steeringAngle = Math.atan(2 * 2.72 * Math.sin(angle) / Math.max(2, Math.hypot(target.x - sim.x, target.z - sim.z)))
    const curve = Math.abs(route.sample(targetDistance).curvature)
    const desiredSpeed = clamp(Math.sqrt(2.4 / Math.max(0.008, curve)), 7, 15)
    const before = sim.distance
    sim.step({
      throttle: clamp((desiredSpeed - speed) * 0.6 + 0.12, 0, 1),
      brake: clamp((speed - desiredSpeed) * 0.45, 0, 1),
      steer: clamp(steeringAngle / (0.61 / (1 + speed * 0.082)), -1, 1),
      handbrake: false,
    }, dt)
    travelled += Math.abs(sim.distance - before)
    seconds += dt
    maxOffset = Math.max(maxOffset, Math.abs(sim.offset))
    if (direction === 1 ? sim.distance > route.length - 5 : sim.distance < 5) break
  }
  assert.ok(direction === 1 ? sim.distance > route.length - 5 : sim.distance < 5, `Stopped at ${sim.distance}m`)
  assert.ok(travelled > route.length - 10)
  assert.equal(sim.collisions, 0)
  assert.ok(maxOffset < 3.6)
  console.log({ direction, seconds, travelled, maxOffset, collisions: sim.collisions })
}

test('actual simulation autonomously drives the full road northbound', () => traverse(1))
test('actual simulation autonomously drives the full road southbound', () => traverse(-1))
