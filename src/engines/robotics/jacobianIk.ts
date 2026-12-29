import type { DhJoint } from '../../types'
import { computeForwardKinematics } from './dhMatrix'

export interface IkSolveResult {
  joints: DhJoint[]
  converged: boolean
  positionErrorM: number
  iterations: number
  nearSingularity: boolean
}

/**
 * Invert a 3×3 matrix (returns null if nearly singular).
 */
function invert3x3(M: number[][]): number[][] | null {
  const [a, b, c] = M[0]
  const [d, e, f] = M[1]
  const [g, h, i] = M[2]
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const D = -(b * i - c * h)
  const E = a * i - c * g
  const F = -(a * h - b * g)
  const G = b * f - c * e
  const H = -(a * f - c * d)
  const I = a * e - b * d
  const det = a * A + b * B + c * C
  if (Math.abs(det) < 1e-10) return null
  const inv = 1 / det
  return [
    [A * inv, D * inv, G * inv],
    [B * inv, E * inv, H * inv],
    [C * inv, F * inv, I * inv],
  ]
}

/**
 * Damped Least-Squares (Levenberg-Marquardt) Jacobian Inverse Kinematics solver
 * for a 6-DOF articulated arm targeting a 3D Cartesian point (X, Y, Z).
 * Clamps joint limits and flags wrist/elbow singularity proximity.
 */
export function solvePositionIk(
  initialJoints: DhJoint[],
  target: [number, number, number],
  maxIters = 150,
  tolerance = 0.001,
  damping = 0.05,
): IkSolveResult {
  const joints: DhJoint[] = initialJoints.map((j) => ({ ...j }))
  const n = joints.length
  const epsRad = 0.005
  const epsDeg = (epsRad * 180) / Math.PI
  let err = Infinity
  let iter = 0
  let nearSingularity = false

  for (; iter < maxIters; iter++) {
    const fk = computeForwardKinematics(joints)
    const ex = target[0] - fk.x
    const ey = target[1] - fk.y
    const ez = target[2] - fk.z
    err = Math.sqrt(ex * ex + ey * ey + ez * ez)
    if (err < tolerance) {
      return { joints, converged: true, positionErrorM: err, iterations: iter, nearSingularity }
    }

    // Build numerical 3×n position Jacobian (meters per radian)
    const J: number[][] = [[], [], []]
    for (let j = 0; j < n; j++) {
      const saved = joints[j].theta
      joints[j].theta = saved + epsDeg
      const fk2 = computeForwardKinematics(joints)
      joints[j].theta = saved
      J[0][j] = (fk2.x - fk.x) / epsRad
      J[1][j] = (fk2.y - fk.y) / epsRad
      J[2][j] = (fk2.z - fk.z) / epsRad
    }

    // Compute J * J^T + lambda^2 * I
    const JJt: number[][] = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ]
    const lam2 = damping * damping
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0
        for (let j = 0; j < n; j++) sum += J[r][j] * J[c][j]
        JJt[r][c] = sum + (r === c ? lam2 : 0)
      }
    }

    // Manipulability check
    const rawDet =
      (JJt[0][0] - lam2) * ((JJt[1][1] - lam2) * (JJt[2][2] - lam2) - JJt[1][2] * JJt[2][1]) -
      JJt[0][1] * (JJt[1][0] * (JJt[2][2] - lam2) - JJt[1][2] * JJt[2][0]) +
      JJt[0][2] * (JJt[1][0] * JJt[2][1] - (JJt[1][1] - lam2) * JJt[2][0])
    if (Math.abs(rawDet) < 1e-6) nearSingularity = true

    const inv = invert3x3(JJt)
    if (!inv) {
      nearSingularity = true
      break
    }

    // v = (J*J^T + lam^2*I)^-1 * e
    const vx = inv[0][0] * ex + inv[0][1] * ey + inv[0][2] * ez
    const vy = inv[1][0] * ex + inv[1][1] * ey + inv[1][2] * ez
    const vz = inv[2][0] * ex + inv[2][1] * ey + inv[2][2] * ez

    // dTheta (radians -> degrees) with safe step clamp
    for (let j = 0; j < n; j++) {
      const dRad = J[0][j] * vx + J[1][j] * vy + J[2][j] * vz
      const dDeg = (dRad * 180) / Math.PI
      const clampedStep = Math.max(-12, Math.min(12, dDeg))
      joints[j].theta = Math.max(joints[j].min, Math.min(joints[j].max, joints[j].theta + clampedStep))
    }
  }

  return {
    joints,
    converged: err < tolerance * 4,
    positionErrorM: err,
    iterations: iter,
    nearSingularity,
  }
}
