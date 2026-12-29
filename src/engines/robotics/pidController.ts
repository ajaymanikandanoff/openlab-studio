/**
 * Discrete PID controller with anti-windup clamping for line-following and heading control.
 */
export class PidController {
  kp: number
  ki: number
  kd: number
  private integral = 0
  private prevError = 0
  private readonly maxIntegral: number

  constructor(kp = 1.4, ki = 0.05, kd = 0.35, maxIntegral = 5) {
    this.kp = kp
    this.ki = ki
    this.kd = kd
    this.maxIntegral = maxIntegral
  }

  reset(): void {
    this.integral = 0
    this.prevError = 0
  }

  update(error: number, dtSec: number): number {
    const dt = Math.max(0.001, dtSec)
    this.integral = Math.max(
      -this.maxIntegral,
      Math.min(this.maxIntegral, this.integral + error * dt),
    )
    const derivative = (error - this.prevError) / dt
    this.prevError = error
    return this.kp * error + this.ki * this.integral + this.kd * derivative
  }
}
