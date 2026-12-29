import type { DhJoint } from '../../types'

/** 4×4 row-major homogeneous transformation matrix */
export type Mat4 = [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
]

export interface EndEffectorPose {
  x: number
  y: number
  z: number
  rollDeg: number
  pitchDeg: number
  yawDeg: number
  matrix: Mat4
  jointPositions: [number, number, number][]
}

const DEG2RAD = Math.PI / 180
const RAD2DEG = 180 / Math.PI

export function identityMat4(): Mat4 {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}

export function mulMat4(A: Mat4, B: Mat4): Mat4 {
  const out = new Array<number>(16).fill(0) as Mat4
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      out[r * 4 + c] =
        A[r * 4 + 0] * B[0 * 4 + c] +
        A[r * 4 + 1] * B[1 * 4 + c] +
        A[r * 4 + 2] * B[2 * 4 + c] +
        A[r * 4 + 3] * B[3 * 4 + c]
    }
  }
  return out
}

/**
 * Standard Denavit-Hartenberg (DH) transformation matrix:
 * Rot_z(theta) * Trans_z(d) * Trans_x(a) * Rot_x(alpha)
 */
export function dhTransform(a: number, alphaDeg: number, d: number, thetaDeg: number): Mat4 {
  const th = thetaDeg * DEG2RAD
  const al = alphaDeg * DEG2RAD
  const ct = Math.cos(th)
  const st = Math.sin(th)
  const ca = Math.cos(al)
  const sa = Math.sin(al)

  return [
    ct, -st * ca, st * sa, a * ct,
    st, ct * ca, -ct * sa, a * st,
    0, sa, ca, d,
    0, 0, 0, 1,
  ]
}

/**
 * Default 6-DOF industrial manipulator DH table (lengths in meters, angles in degrees).
 * Roughly modeled after a compact tabletop 6-axis cobot (reach ~0.78m).
 */
export const DEFAULT_6DOF_DH: DhJoint[] = [
  { name: 'J1 Base', a: 0.0, alpha: 90, d: 0.24, theta: 0, min: -170, max: 170 },
  { name: 'J2 Shoulder', a: 0.34, alpha: 0, d: 0.0, theta: 35, min: -90, max: 135 },
  { name: 'J3 Elbow', a: 0.0, alpha: 90, d: 0.0, theta: -30, min: -135, max: 135 },
  { name: 'J4 Wrist Roll', a: 0.0, alpha: -90, d: 0.28, theta: 0, min: -180, max: 180 },
  { name: 'J5 Wrist Pitch', a: 0.0, alpha: 90, d: 0.0, theta: 45, min: -120, max: 120 },
  { name: 'J6 Tool Flange', a: 0.0, alpha: 0, d: 0.12, theta: 0, min: -180, max: 180 },
]

/** Compute full Forward Kinematics for a chain of DH joints */
export function computeForwardKinematics(joints: DhJoint[]): EndEffectorPose {
  let T = identityMat4()
  const jointPositions: [number, number, number][] = [[0, 0, 0]]

  for (const j of joints) {
    T = mulMat4(T, dhTransform(j.a, j.alpha, j.d, j.theta))
    jointPositions.push([T[3], T[7], T[11]])
  }

  // Extract Z-Y-X Euler angles (yaw, pitch, roll)
  const r00 = T[0],
    r10 = T[4],
    r20 = T[8],
    r21 = T[9],
    r22 = T[10]
  const sy = Math.sqrt(r00 * r00 + r10 * r10)
  let roll = 0,
    pitch = 0,
    yaw = 0
  if (sy > 1e-6) {
    roll = Math.atan2(r21, r22)
    pitch = Math.atan2(-r20, sy)
    yaw = Math.atan2(r10, r00)
  } else {
    roll = Math.atan2(-T[6], T[5])
    pitch = Math.atan2(-r20, sy)
    yaw = 0
  }

  return {
    x: T[3],
    y: T[7],
    z: T[11],
    rollDeg: roll * RAD2DEG,
    pitchDeg: pitch * RAD2DEG,
    yawDeg: yaw * RAD2DEG,
    matrix: T,
    jointPositions,
  }
}
