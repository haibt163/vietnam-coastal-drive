import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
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
  sim.recover(120)
  run(sim, 2, { ...idleInput, throttle: 1 })
  assert.ok(sim.speed > 4 && sim.distance > 124)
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

test('reverse holds at the starting barrier and pulls away cleanly', () => {
  const sim = new Simulation(route)
  const reverse = { ...idleInput, brake: 1 }
  run(sim, 0.18, reverse)
  assert.equal(sim.speed, 0)
  run(sim, 0.4, reverse)
  assert.ok(sim.speed < -0.5)
  run(sim, 4.5, reverse)
  assert.equal(sim.collisions, 1)
  assert.ok(sim.distance >= 2.1)
  assert.ok(sim.speed > -0.2)
  run(sim, 2, { ...idleInput, throttle: 1 })
  assert.ok(sim.speed > 4)
  assert.ok(sim.distance > 6)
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

// Use a straight road with a constant grade so acceleration and braking
// results do not depend on the vehicle's line through a particular bend.
function testRoad(grade: number) {
  const sample = (distance: number) => ({ x: 0, y: distance * grade, z: distance, heading: 0, grade, curvature: 0 })
  return {
    length: 1800,
    sample,
    at: (distance: number, offset: number) => new Vector3(offset, sample(distance).y + 0.04, distance),
    nearest: (x: number, z: number) => ({ distance: z, offset: x, point: sample(z) }),
    rightEdge: () => 4,
  }
}

function accelerationTime(sim: Simulation, kmh: number) {
  const accelerator = { ...idleInput, throttle: 1 }
  for (let i = 1; i <= 60 * 35; i++) {
    sim.step(accelerator, dt)
    if (sim.speed * 3.6 >= kmh) return i * dt
  }
  return Infinity
}

function brakingDistance(sim: Simulation, kmh: number) {
  sim.recover(850)
  sim.speed = kmh / 3.6
  for (let i = 0; i < 60 * 10 && sim.speed > 0; i++) sim.step({ ...idleInput, brake: 1 }, dt)
  assert.ok(sim.speed <= 0)
  return sim.distance - 850
}

test('passenger car acceleration, stopping and steering envelope', () => {
  const sim = new Simulation(testRoad(0))
  sim.recover(100)
  const zeroTo60 = accelerationTime(sim, 60)
  sim.recover(100)
  const zeroTo100 = accelerationTime(sim, 100)
  const stop60 = brakingDistance(sim, 60)
  const stop80 = brakingDistance(sim, 80)
  const steering = { ...idleInput, steer: 1 }
  sim.recover(850)
  run(sim, 2, steering)
  sim.speed = 2
  const slowYaw = sim.yaw
  sim.step(steering, dt)
  const radius = sim.speed * dt / Math.abs(wrapAngle(sim.yaw - slowYaw))

  sim.recover(850)
  sim.speed = 80 / 3.6
  let lateral80 = 0
  for (let i = 0; i < 30; i++) {
    const yaw = sim.yaw
    sim.step(steering, dt)
    lateral80 = Math.max(lateral80, sim.speed * Math.abs(wrapAngle(sim.yaw - yaw)) / dt)
  }
  assert.ok(zeroTo60 > 4.5 && zeroTo60 < 8)
  assert.ok(zeroTo100 > 13 && zeroTo100 < 22)
  assert.ok(stop60 > 14 && stop60 < 21)
  assert.ok(stop80 > 25 && stop80 < 36)
  assert.ok(radius > 3.8 && radius < 4.5)
  assert.ok(lateral80 > 6 && lateral80 <= 7.5)
  assert.ok(sim.roll > 0.02, 'The body rolls toward the outside of the right-hand turn')
  console.log({ zeroTo60, zeroTo100, stop60, stop80, radius, lateral80 })
})

test('coasting, climbing and cruise on positive and negative 8% grades', () => {
  const sim = new Simulation(testRoad(0.08))
  sim.recover(850, 1)
  const uphill60 = accelerationTime(sim, 60)
  const coast = [1, -1].map(direction => {
    sim.recover(850, direction)
    sim.speed = 10
    run(sim, 5)
    return sim.speed * 3.6
  })
  const cruise = [1, -1].map(direction => {
    sim.recover(850, direction)
    sim.speed = 50 / 3.6
    sim.toggleCruise()
    let maxError = 0
    for (let i = 0; i < 60 * 10; i++) {
      sim.step(idleInput, dt)
      maxError = Math.max(maxError, Math.abs(sim.speed * 3.6 - 50))
    }
    return maxError
  })
  assert.ok(uphill60 > 7 && uphill60 < 10)
  assert.ok(coast[0] < 27 && coast[1] > 36)
  assert.ok(cruise.every(error => error < 1))
  console.log({ uphill60, coast, cruise })
})

test('held keyboard inputs clear the tightest hairpin both ways before lane recovery', () => {
  const apex = route.points.reduce((tightest, point, index) =>
    Math.abs(point.curvature) > Math.abs(route.points[tightest].curvature) ? index : tightest, 0) * route.step
  for (const direction of [1, -1]) {
    const sim = new Simulation(route)
    sim.recover(apex - 42 * direction, direction)
    let controls = idleInput
    let maxLaneError = 0
    let maxLateral = 0
    let apexSpeed = 0
    for (let i = 0; i < 60 * 22; i++) {
      if (i % 6 === 0) {
        const aim = route.at(sim.distance + direction * 4.5, 1.85 * direction)
        const yawError = wrapAngle(Math.atan2(aim.x - sim.x, aim.z - sim.z) - sim.yaw)
        controls = {
          throttle: Number(sim.speed < 5),
          brake: Number(sim.speed > 5.6),
          steer: Math.abs(yawError) > 0.035 ? Math.sign(yawError) : 0,
          handbrake: false,
        }
      }
      const before = sim.distance
      sim.step(controls, dt)
      if ((before - apex) * direction < 0 && (sim.distance - apex) * direction >= 0) apexSpeed = sim.speed * 3.6
      maxLaneError = Math.max(maxLaneError, Math.abs(sim.offset - 1.85 * direction))
      maxLateral = Math.max(maxLateral, Math.abs(sim.lateralAcceleration))
      if ((sim.distance - apex) * direction > 32) break
    }
    assert.ok((sim.distance - apex) * direction > 32, `Hairpin ended at ${sim.distance} m`)
    assert.equal(sim.collisions, 0)
    assert.ok(maxLaneError < 1.25, `Hairpin lane error ${maxLaneError} m`)
    assert.ok(apexSpeed > 15 && apexSpeed < 22)
    const arrived = sim.distance
    sim.recover(arrived, direction)
    const position = route.at(arrived, 1.85 * direction)
    assert.equal(sim.distance, arrived)
    assert.equal(sim.offset, 1.85 * direction)
    assert.deepEqual([sim.x, sim.y, sim.z], [position.x, position.y, position.z])
    assert.equal(sim.speed, 0)
    assert.equal(sim.pitch, 0)
    assert.equal(sim.roll, -0.01)
    console.log({ apex, direction, apexSpeed, maxLaneError, maxLateral, collisions: sim.collisions })
  }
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
