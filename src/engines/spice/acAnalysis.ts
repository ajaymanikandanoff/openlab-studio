import type { Netlist, PlacedComponent } from '../../types'
import { getComponentDef } from '../../data/componentLibrary'
import { pinKey } from './netlist'

export interface AcSweepPoint {
  freqHz: number
  magDb: number
  phaseDeg: number
}

interface Complex {
  re: number
  im: number
}

const cAdd = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im })
const cSub = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im })
const cMul = (a: Complex, b: Complex): Complex => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
})
const cDiv = (a: Complex, b: Complex): Complex => {
  const denom = b.re * b.re + b.im * b.im || 1e-24
  return {
    re: (a.re * b.re + a.im * b.im) / denom,
    im: (a.im * b.re - a.re * b.im) / denom,
  }
}
const cAbs = (a: Complex): number => Math.sqrt(a.re * a.re + a.im * a.im)

function solveComplexLinear(A: Complex[][], b: Complex[]): Complex[] | null {
  const n = b.length
  const M = A.map((row) => row.map((v) => ({ ...v })))
  const rhs = b.map((v) => ({ ...v }))

  for (let col = 0; col < n; col++) {
    let pivotRow = col
    let maxMag = cAbs(M[col][col])
    for (let r = col + 1; r < n; r++) {
      const m = cAbs(M[r][col])
      if (m > maxMag) {
        maxMag = m
        pivotRow = r
      }
    }
    if (maxMag < 1e-18) return null
    if (pivotRow !== col) {
      ;[M[col], M[pivotRow]] = [M[pivotRow], M[col]]
      ;[rhs[col], rhs[pivotRow]] = [rhs[pivotRow], rhs[col]]
    }
    const piv = M[col][col]
    for (let r = col + 1; r < n; r++) {
      const factor = cDiv(M[r][col], piv)
      M[r][col] = { re: 0, im: 0 }
      for (let k = col + 1; k < n; k++) {
        M[r][k] = cSub(M[r][k], cMul(factor, M[col][k]))
      }
      rhs[r] = cSub(rhs[r], cMul(factor, rhs[col]))
    }
  }

  const x: Complex[] = new Array(n).fill(null).map(() => ({ re: 0, im: 0 }))
  for (let r = n - 1; r >= 0; r--) {
    let sum = { ...rhs[r] }
    for (let k = r + 1; k < n; k++) {
      sum = cSub(sum, cMul(M[r][k], x[k]))
    }
    x[r] = cDiv(sum, M[r][r])
  }
  return x
}

/**
 * Genuine small-signal complex AC Frequency Sweep (Bode Magnitude dB & Phase deg)
 * over logarithmic frequency decades using live R, L, C, and op-amp netlist values.
 */
export function runAcSweep(
  components: PlacedComponent[],
  netlist: Netlist,
  outNode: number,
  fStart = 10,
  fEnd = 100000,
  points = 48,
): AcSweepPoint[] {
  if (!netlist.hasGround || outNode <= 0) return []

  const nodeIds = new Set<number>()
  for (const nid of Object.values(netlist.pinToNode)) {
    if (nid > 0) nodeIds.add(nid)
  }
  const sorted = Array.from(nodeIds).sort((a, b) => a - b)
  const rowOf = new Map<number, number>()
  sorted.forEach((n, i) => rowOf.set(n, i))
  const numNodes = sorted.length
  const nOf = (cid: string, pid: string) => netlist.pinToNode[pinKey(cid, pid)] ?? -1

  // Identify AC/DC excitation sources (1V test phasor on primary AC source)
  const sources = components.filter(
    (c) =>
      c.kind === 'ac_source' ||
      c.kind === 'pulse_source' ||
      c.kind === 'dc_source' ||
      c.kind === 'lab_supply',
  )
  const opAmps = components.filter((c) => c.kind === 'opamp')
  if (sources.length === 0) return []

  const primary = sources[0]
  const dim = numNodes + sources.length + opAmps.length
  const outRow = rowOf.get(outNode)
  if (outRow === undefined) return []

  const results: AcSweepPoint[] = []
  const logStart = Math.log10(Math.max(1, fStart))
  const logEnd = Math.log10(Math.max(fStart + 1, fEnd))

  for (let i = 0; i < points; i++) {
    const freqHz = Math.pow(10, logStart + ((logEnd - logStart) * i) / (points - 1))
    const omega = 2 * Math.PI * freqHz

    const A: Complex[][] = Array.from({ length: dim }, () =>
      Array.from({ length: dim }, () => ({ re: 0, im: 0 })),
    )
    const b: Complex[] = Array.from({ length: dim }, () => ({ re: 0, im: 0 }))

    const stampY = (n1: number, n2: number, y: Complex) => {
      const r1 = rowOf.get(n1)
      const r2 = rowOf.get(n2)
      if (r1 !== undefined) A[r1][r1] = cAdd(A[r1][r1], y)
      if (r2 !== undefined) A[r2][r2] = cAdd(A[r2][r2], y)
      if (r1 !== undefined && r2 !== undefined) {
        A[r1][r2] = cSub(A[r1][r2], y)
        A[r2][r1] = cSub(A[r2][r1], y)
      }
    }

    for (let r = 0; r < numNodes; r++) {
      A[r][r] = cAdd(A[r][r], { re: 1e-12, im: 0 })
    }

    sources.forEach((src, sIdx) => {
      const k = numNodes + sIdx
      const rA = rowOf.get(nOf(src.id, 'pos'))
      const rB = rowOf.get(nOf(src.id, 'neg'))
      if (rA !== undefined) {
        A[rA][k] = { re: 1, im: 0 }
        A[k][rA] = { re: 1, im: 0 }
      }
      if (rB !== undefined) {
        A[rB][k] = { re: -1, im: 0 }
        A[k][rB] = { re: -1, im: 0 }
      }
      b[k] = src.id === primary.id ? { re: 1, im: 0 } : { re: 0, im: 0 }
    })

    for (const c of components) {
      const m = getComponentDef(c.kind).simModel
      if (m?.type === 'resistor') {
        const R = Math.max(0.1, Number(m.propKey ? (c.props[m.propKey] ?? m.ohms ?? 1000) : (m.ohms ?? 1000)))
        stampY(nOf(c.id, 'a'), nOf(c.id, 'b'), { re: 1 / R, im: 0 })
      } else if (m?.type === 'capacitor') {
        const C = Math.max(1e-12, Number(c.props.capacitanceUf ?? m.uf ?? 1) * 1e-6)
        stampY(nOf(c.id, 'a'), nOf(c.id, 'b'), { re: 0, im: omega * C })
      } else if (m?.type === 'inductor') {
        const L = Math.max(1e-9, Number(c.props.inductanceMh ?? m.mh ?? 10) * 1e-3)
        stampY(nOf(c.id, 'a'), nOf(c.id, 'b'), { re: 0, im: -1 / (omega * L) })
      }
    }

    opAmps.forEach((op, idx) => {
      const k = numNodes + sources.length + idx
      const rp = rowOf.get(nOf(op.id, 'in_pos'))
      const rn = rowOf.get(nOf(op.id, 'in_neg'))
      const ro = rowOf.get(nOf(op.id, 'out'))
      const gain = Math.max(100, Number(op.props.gain ?? 100000))
      if (ro !== undefined) {
        A[ro][k] = { re: 1, im: 0 }
        A[k][ro] = { re: 1, im: 0 }
      }
      if (rp !== undefined) A[k][rp] = { re: -gain, im: 0 }
      if (rn !== undefined) A[k][rn] = { re: gain, im: 0 }
    })

    const sol = solveComplexLinear(A, b)
    if (!sol) continue
    const vOut = sol[outRow]
    const mag = Math.max(1e-9, cAbs(vOut))
    const magDb = 20 * Math.log10(mag)
    const phaseDeg = (Math.atan2(vOut.im, vOut.re) * 180) / Math.PI
    results.push({ freqHz: Math.round(freqHz), magDb: Number(magDb.toFixed(2)), phaseDeg: Number(phaseDeg.toFixed(1)) })
  }

  return results
}
