import { Route, clamp, wrapAngle } from './route'

export interface DriveInput {
  throttle: number
  brake: number
  steer: number
  handbrake: boolean
}

export const idleInput: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false }

export class Simulation {
  x = 0
  z = 0
  y = 0
  yaw = 0
  speed = 0
  steer = 0
  distance = 8
  offset = 1.85
  grade = 0
  roll = 0
  braking = false
  load = 0
  cruise: number | null = null
  collisions = 0

  constructor(readonly route: Route) {
    this.recover(8)
  }

  recover(distance = this.distance, direction = 1) {
    this.distance = clamp(distance, 3, this.route.length - 3)
    this.offset = 1.85 * direction
    const point = this.route.sample(this.distance)
    const position = this.route.at(this.distance, this.offset)
    this.x = position.x
    this.y = position.y
    this.z = position.z
    this.yaw = point.heading + (direction === -1 ? Math.PI : 0)
    this.grade = point.grade * direction
    this.speed = 0
    this.steer = 0
    this.roll = 0
    this.cruise = null
    this.braking = false
    this.load = 0
  }

  toggleCruise() {
    this.cruise = this.cruise === null && this.speed > 2 ? this.speed : null
  }

  step(input: DriveInput, dt: number) {
    const maxForward = 26
    const maxReverse = 6.5
    let throttle = clamp(input.throttle, 0, 1)
    let brake = clamp(input.brake, 0, 1)
    if (throttle > 0 || brake > 0 || input.handbrake) this.cruise = null
    if (this.cruise !== null) {
      throttle = clamp((this.cruise - this.speed) * 0.65 + 0.09, 0, 1)
      brake = clamp((this.speed - this.cruise) * 0.3, 0, 0.5)
    }
    this.load = throttle
    const direction = Math.sign(this.speed)
    const absSpeed = Math.abs(this.speed)
    const resistance = 0.28 + absSpeed * 0.016 + absSpeed * absSpeed * 0.0014
    let acceleration = -direction * resistance
    if (throttle > 0) acceleration += throttle * (this.speed < -0.25 ? 6.8 : 4.15 * (1 - clamp(this.speed / maxForward, 0, 1) * 0.67))
    if (brake > 0) acceleration -= brake * (this.speed > 0.25 ? 7.7 : 2.35 * (1 - clamp(-this.speed / maxReverse, 0, 1) * 0.7))
    if (input.handbrake) acceleration -= direction * 10.8
    if (absSpeed > 0.15) acceleration -= 9.81 * this.grade * 0.62
    const oldSpeed = this.speed
    this.speed = clamp(this.speed + acceleration * dt, -maxReverse, maxForward)
    if (throttle === 0 && brake === 0 && oldSpeed * this.speed < 0) this.speed = 0
    if (input.handbrake && (Math.abs(this.speed) < 0.3 || oldSpeed * this.speed < 0)) this.speed = 0
    this.braking = brake > 0.08 && oldSpeed > 0.25 || input.handbrake
    const targetSteer = clamp(input.steer, -1, 1) * (0.61 / (1 + absSpeed * 0.082))
    this.steer += (targetSteer - this.steer) * (1 - Math.exp(-dt * 6.4))
    const yawRate = this.speed * Math.tan(this.steer) / 2.72
    this.yaw = wrapAngle(this.yaw + yawRate * dt)
    this.x += Math.sin(this.yaw) * this.speed * dt
    this.z += Math.cos(this.yaw) * this.speed * dt
    let nearest = this.route.nearest(this.x, this.z)
    const angle = wrapAngle(this.yaw - nearest.point.heading)
    const lateralExtent = Math.abs(Math.cos(angle)) * 0.93 + Math.abs(Math.sin(angle)) * 2.15
    const rightLimit = this.route.rightEdge(nearest.distance) + 0.9 - lateralExtent
    const leftLimit = -5.0 + lateralExtent
    const bounded = clamp(nearest.offset, leftLimit, rightLimit)
    const along = (this.x - nearest.point.x) * Math.sin(nearest.point.heading)
      + (this.z - nearest.point.z) * Math.cos(nearest.point.heading)
    const longitudinalExtent = Math.abs(Math.cos(angle)) * 2.15 + Math.abs(Math.sin(angle)) * 0.93
    const endCollision = nearest.distance <= longitudinalExtent && along < longitudinalExtent
      || nearest.distance >= this.route.length - longitudinalExtent && along > -longitudinalExtent
    if (bounded !== nearest.offset || endCollision) {
      const stopDistance = clamp(nearest.distance, longitudinalExtent, this.route.length - longitudinalExtent)
      const position = this.route.at(stopDistance, bounded)
      this.x = position.x
      this.z = position.z
      this.collisions++
      this.speed *= endCollision ? 0 : 0.72
      this.cruise = null
      nearest = this.route.nearest(this.x, this.z)
    }
    this.distance = nearest.distance
    this.offset = nearest.offset
    this.y = nearest.point.y + 0.04 - Math.abs(this.offset) * 0.01
    this.grade = nearest.point.grade * Math.cos(wrapAngle(this.yaw - nearest.point.heading))
    this.roll += (clamp(yawRate * this.speed * -0.011, -0.12, 0.12) - this.roll) * (1 - Math.exp(-dt * 5))
  }
}
