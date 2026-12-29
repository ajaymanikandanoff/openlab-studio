import { describe, expect, it } from 'vitest'
import { computeForwardKinematics, DEFAULT_6DOF_DH } from '../dhMatrix'
import { solvePositionIk } from '../jacobianIk'
import { PidController } from '../pidController'

describe('6-DOF DH Kinematics & PID', () => {
  it('computes consistent FK joint positions along the 6-DOF chain', () => {
    const fk = computeForwardKinematics(DEFAULT_6DOF_DH)
    expect(fk.jointPositions.length).toBe(7)
    expect(fk.jointPositions[0]).toEqual([0, 0, 0])
    expect(Number.isFinite(fk.x)).toBe(true)
    expect(Number.isFinite(fk.y)).toBe(true)
    expect(Number.isFinite(fk.z)).toBe(true)
    // Reach should stay within tabletop cobot workspace (< 0.85m)
    const dist = Math.sqrt(fk.x * fk.x + fk.y * fk.y + fk.z * fk.z)
    expect(dist).toBeGreaterThan(0.1)
    expect(dist).toBeLessThan(0.85)
  })

  it('round-trips FK -> IK -> FK within 5 mm accuracy', () => {
    const targetPose = DEFAULT_6DOF_DH.map((j, idx) => ({
      ...j,
      theta: idx === 0 ? 40 : idx === 1 ? 25 : idx === 2 ? -45 : j.theta,
    }))
    const goalFk = computeForwardKinematics(targetPose)
    const ik = solvePositionIk(DEFAULT_6DOF_DH, [goalFk.x, goalFk.y, goalFk.z])
    expect(ik.positionErrorM).toBeLessThan(0.005)
    expect(ik.converged).toBe(true)
  })

  it('drives PID controller error response cleanly with anti-windup', () => {
    const pid = new PidController(2.0, 0.5, 0.1, 2.0)
    const out1 = pid.update(1.0, 0.1)
    expect(out1).toBeGreaterThan(2.0)
    pid.reset()
    expect(pid.update(0, 0.1)).toBe(0)
  })
})
