import { type Route, clamp, wrapAngle } from './route'

export interface DriveInput {
  throttle: number
  brake: number
  steer: number
  handbrake: boolean
}

export const idleInput: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false }

const maxForwardSpeed = 29.2
const maxReverseSpeed = 6.5
const wheelbase = 2.72
const serviceBraking = 8.2
const roadCrown = 0.01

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
  pitch = 0
  lateralAcceleration = 0
  braking = false
  load = 0
  cruise: number | null = null
  collisions = 0
  private brakePressure = 0
  private reverseWait = 0
  private touchingBarrier = false

  constructor(readonly route: Pick<Route, 'length' | 'sample' | 'at' | 'nearest' | 'rightEdge'>) {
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
    this.roll = -roadCrown
    this.pitch = 0
    this.lateralAcceleration = 0
    this.cruise = null
    this.braking = false
    this.load = 0
    this.brakePressure = 0
    this.reverseWait = 0
    this.touchingBarrier = false
  }

  toggleCruise() {
    this.cruise = this.cruise === null && this.speed > 2 ? this.speed : null
  }

  step(input: DriveInput, dt: number) {
    let throttle = clamp(input.throttle, 0, 1)
    let brake = clamp(input.brake, 0, 1)
    const oldSpeed = this.speed
    const absSpeed = Math.abs(oldSpeed)
    const direction = Math.sign(oldSpeed)
    // Road grade is rise/run. Project gravity onto the road tangent.
    const hillLoad = 9.81 * this.grade / Math.hypot(1, this.grade)
    const rollingAndDrag = 0.14 + absSpeed * absSpeed * 0.00165
    const engineBraking = (0.22 + absSpeed * 0.011) * clamp(absSpeed / 2, 0, 1)
    const enginePull = 4.05 * (1 - clamp(oldSpeed / maxForwardSpeed, 0, 1) * 0.58)
    if (throttle > 0 || brake > 0 || input.handbrake) this.cruise = null
    if (this.cruise !== null) {
      const demand = (this.cruise - oldSpeed) * 1.9 + rollingAndDrag + engineBraking + hillLoad
      throttle = clamp(demand / (enginePull + engineBraking), 0, 1)
      brake = clamp(-demand / serviceBraking, 0, 0.5)
    }

    const reverseRequested = oldSpeed <= 0 && brake > 0 && throttle === 0 && this.cruise === null && !input.handbrake
    this.reverseWait = reverseRequested ? this.reverseWait + dt : 0
    const reversing = reverseRequested && this.reverseWait >= 0.24
    const power = brake > 0 || input.handbrake ? 0 : throttle
    this.load += (power - this.load) * (1 - Math.exp(-dt / (power > this.load ? 0.20 : 0.09)))
    const servicePedal = oldSpeed > 0 ? brake : oldSpeed < 0 ? throttle : 0
    this.brakePressure += (servicePedal - this.brakePressure) * (1 - Math.exp(-dt / 0.11))

    const resistance = rollingAndDrag + engineBraking * (reversing ? 1 - brake : 1 - this.load)
    const brakeForce = input.handbrake ? 10.2 : this.brakePressure * serviceBraking
    let acceleration = -direction * (resistance + brakeForce) - hillLoad
    if (oldSpeed >= 0 && brake === 0 && !input.handbrake) acceleration += this.load * enginePull
    if (reversing) acceleration -= brake * 2.45 * (1 - absSpeed / maxReverseSpeed * 0.64)
    this.speed = clamp(oldSpeed + acceleration * dt, -maxReverseSpeed, maxForwardSpeed)
    // Come to rest before selecting the opposite direction. At a stop the
    // transmission holds on a grade until the driver requests movement.
    if (oldSpeed > 0 || (oldSpeed === 0 && power > 0)) this.speed = Math.max(0, this.speed)
    else if (oldSpeed < 0 || reversing) this.speed = Math.min(0, this.speed)
    else this.speed = 0
    this.braking = this.brakePressure > 0.08 || input.handbrake

    const targetSteer = clamp(input.steer, -1, 1) * (0.61 / (1 + absSpeed * 0.082))
    this.steer += (targetSteer - this.steer) * (1 - Math.exp(-dt * (targetSteer === 0 ? 8.5 : 6.4)))
    const requestedYaw = this.speed * Math.tan(this.steer) / wheelbase
    const requestedLateral = requestedYaw * this.speed
    // A smooth dry-road grip limit gives progressive understeer. Braking
    // uses some of the available grip, so steering into a bend needs care.
    const lateralGrip = 7.4 * (1 - this.brakePressure * 0.22)
    const yawRate = requestedYaw / (1 + (requestedLateral / lateralGrip) ** 4) ** 0.25
    this.lateralAcceleration = yawRate * this.speed
    this.yaw = wrapAngle(this.yaw + yawRate * dt)
    this.x += Math.sin(this.yaw) * this.speed * dt
    this.z += Math.cos(this.yaw) * this.speed * dt
    let nearest = this.route.nearest(this.x, this.z)
    const angle = wrapAngle(this.yaw - nearest.point.heading)
    const lateralExtent = Math.abs(Math.cos(angle)) * 0.93 + Math.abs(Math.sin(angle)) * 2.15
    const rightLimit = this.route.rightEdge(nearest.distance) + 0.9 - lateralExtent
    const leftLimit = -5.0 + lateralExtent
    const bounded = clamp(nearest.offset, leftLimit, rightLimit)
    const longitudinalExtent = Math.abs(Math.cos(angle)) * 2.15 + Math.abs(Math.sin(angle)) * 0.93
    const endClearance = Math.min(nearest.distance, this.route.length - nearest.distance) - longitudinalExtent
    const endCollision = endClearance < -0.001
    if (bounded !== nearest.offset || endCollision) {
      const stopDistance = clamp(nearest.distance, longitudinalExtent, this.route.length - longitudinalExtent)
      const position = this.route.at(stopDistance, bounded)
      this.x = position.x
      this.z = position.z
      const approach = Math.abs(Math.sin(angle))
      const impact = !this.touchingBarrier
      if (impact) this.collisions++
      this.touchingBarrier = true
      if (endCollision) this.speed = 0
      else if (impact) this.speed *= 0.84 - approach * 0.62
      else this.speed *= Math.exp(-dt * (2.4 + approach * 9.5))
      this.cruise = null
      nearest = this.route.nearest(this.x, this.z)
    } else if (Math.min(endClearance, nearest.offset - leftLimit, rightLimit - nearest.offset) > 0.08) {
      this.touchingBarrier = false
    }
    this.distance = nearest.distance
    this.offset = nearest.offset
    const alignment = Math.cos(this.yaw - nearest.point.heading)
    this.y = nearest.point.y + 0.04 - Math.abs(this.offset) * roadCrown
    this.grade = nearest.point.grade * alignment
    const crossfall = -roadCrown * clamp(this.offset / 0.85, -1, 1) * alignment
    const targetRoll = crossfall + this.lateralAcceleration * 0.0105
    this.roll += (targetRoll - this.roll) * (1 - Math.exp(-dt * 5))
    const targetPitch = clamp((this.speed - oldSpeed) / dt * 0.006, -0.048, 0.025)
    this.pitch += (targetPitch - this.pitch) * (1 - Math.exp(-dt * 7))
  }
}
