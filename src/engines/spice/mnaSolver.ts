import type {
  ComponentTelemetry,
  McuPinState,
  Netlist,
  PlacedComponent,
  SimulationResult,
} from '../../types'
import { getComponentDef } from '../../data/componentLibrary'
import { pinKey } from './netlist'

/**
 * Adapter interface allowing an external WASM solver (e.g. eecircuit-engine / ngspice)
 * to be plugged in seamlessly without altering UI or orchestrator code.
 */
export interface SpiceSolverAdapter {
  readonly name: string
  reset(): void
  step(
    components: PlacedComponent[],
    netlist: Netlist,
    dt: number,
    timeSec: number,
    mcuPins?: Record<string, Record<string, McuPinState>>,
  ): SimulationResult
}

interface CompanionState {
  prevV: number
  prevI: number
}

const G_MIN = 1e-12
const VT = 0.02585

/** Estimate LED forward voltage parameters from color hex (exact Vf at ~15 mA) */
function ledParams(color: string): { is: number; nVt: number; vfNom: number } {
  switch (color.toLowerCase()) {
    case '#3b82f6':
    case '#8b5cf6':
      return { is: 1e-14, nVt: 0.107, vfNom: 3.0 }
    case '#f8fafc':
      return { is: 1e-14, nVt: 0.111, vfNom: 3.1 }
    case '#10b981':
    case '#06b6d4':
      return { is: 1e-14, nVt: 0.075, vfNom: 2.1 }
    case '#f59e0b':
    case '#eab308':
    case '#f97316':
      return { is: 1e-14, nVt: 0.0715, vfNom: 2.0 }
    default:
      return { is: 1e-14, nVt: 0.068, vfNom: 1.9 }
  }
}

/** Shockley diode current and derivative with smooth linear continuation above vCrit */
function diodeEval(vd: number, isVal: number, nVt: number): { id: number; gd: number } {
  const safeIs = Math.max(1e-18, isVal)
  const safeNVt = Math.max(0.02, nVt)
  const vCrit = Math.min(4.0, safeNVt * Math.log(1e-2 / safeIs + 1) + 0.3)
  const vClamped = Math.max(-50, vd)
  if (vClamped > vCrit) {
    const expCrit = Math.exp(vCrit / safeNVt)
    const idCrit = safeIs * (expCrit - 1)
    const gdCrit = (safeIs / safeNVt) * expCrit
    return { id: idCrit + gdCrit * (vClamped - vCrit), gd: Math.max(G_MIN, gdCrit) }
  }
  const expV = Math.exp(vClamped / safeNVt)
  return { id: safeIs * (expV - 1), gd: Math.max(G_MIN, (safeIs / safeNVt) * expV) }
}

function limitVd(vNew: number, vOld: number, vMaxStep = 0.8): number {
  const delta = vNew - vOld
  if (Math.abs(delta) <= vMaxStep) return vNew
  return vOld + Math.sign(delta) * vMaxStep
}

function solveLinearSystem(A: Float64Array[], b: Float64Array): Float64Array | null {
  const n = b.length
  if (n === 0) return new Float64Array(0)

  const M = A.map((row) => Float64Array.from(row))
  const rhs = Float64Array.from(b)

  for (let col = 0; col < n; col++) {
    let pivotRow = col
    let maxVal = Math.abs(M[col][col])
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row][col])
      if (val > maxVal) {
        maxVal = val
        pivotRow = row
      }
    }
    if (maxVal < 1e-13 || !Number.isFinite(maxVal)) return null
    if (pivotRow !== col) {
      ;[M[col], M[pivotRow]] = [M[pivotRow], M[col]]
      const tmpVal = rhs[col]
      rhs[col] = rhs[pivotRow]
      rhs[pivotRow] = tmpVal
    }
    const pivot = M[col][col]
    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col] / pivot
      if (factor === 0) continue
      M[row][col] = 0
      for (let k = col + 1; k < n; k++) M[row][k] -= factor * M[col][k]
      rhs[row] -= factor * rhs[col]
    }
  }

  const x = new Float64Array(n)
  for (let row = n - 1; row >= 0; row--) {
    let sum = rhs[row]
    for (let k = row + 1; k < n; k++) sum -= M[row][k] * x[k]
    const diag = M[row][row]
    if (Math.abs(diag) < 1e-13) return null
    x[row] = sum / diag
  }
  return x
}

export function evalAcSource(comp: PlacedComponent, timeSec: number): number {
  const amp = Number(comp.props.amplitude ?? 5)
  const freq = Math.max(0.01, Number(comp.props.frequency ?? 100))
  const offset = Number(comp.props.offset ?? 0)
  const waveform = String(comp.props.waveform ?? 'sine')
  const phase = (timeSec * freq) % 1
  if (waveform === 'square') return offset + (phase < 0.5 ? amp : -amp)
  if (waveform === 'triangle') return offset + amp * (phase < 0.5 ? 4 * phase - 1 : 3 - 4 * phase)
  return offset + amp * Math.sin(2 * Math.PI * freq * timeSec)
}

export function ldrResistance(lightPct: number): number {
  const clamped = Math.max(0, Math.min(100, lightPct))
  return 100000 * Math.pow(0.004, clamped / 100)
}

export function ntcResistance(tempC: number, r0 = 10000, beta = 3950): number {
  const tK = Math.max(220, tempC + 273.15)
  return r0 * Math.exp(beta * (1 / tK - 1 / 298.15))
}

interface VSourceEntry {
  compId: string
  pinA: number
  pinB: number
  voltage: number
  rSeries: number
  branchIdx: number
}

/**
 * Universal Pure-TypeScript Modified Nodal Analysis (MNA) SPICE solver.
 * Dynamically executes `def.simModel` across ALL 530+ components in JaX Studio.
 */
export class MnaSpiceSolver implements SpiceSolverAdapter {
  readonly name = 'JaX MNA Solver (TS · 530+ Models)'
  private companions = new Map<string, CompanionState>()
  private lastVoltages = new Map<number, number>()

  reset(): void {
    this.companions.clear()
    this.lastVoltages.clear()
  }

  step(
    components: PlacedComponent[],
    netlist: Netlist,
    dt: number,
    timeSec: number,
    mcuPins?: Record<string, Record<string, McuPinState>>,
  ): SimulationResult {
    const safeDt = Math.max(1e-6, Math.min(dt, 0.05))

    if (!netlist.hasGround) {
      return {
        timeSec,
        nodeVoltages: {},
        componentTelemetry: {},
        converged: false,
        iterations: 0,
        singularMatrix: true,
        errorMessage: 'Missing Ground (GND) reference node 0.',
      }
    }

    const nodeIds = new Set<number>()
    for (const nodeId of Object.values(netlist.pinToNode)) {
      if (nodeId > 0) nodeIds.add(nodeId)
    }
    const sortedNodes = Array.from(nodeIds).sort((a, b) => a - b)
    const nodeToRow = new Map<number, number>()
    sortedNodes.forEach((nid, i) => nodeToRow.set(nid, i))
    const numNodes = sortedNodes.length

    if (numNodes === 0) {
      return {
        timeSec,
        nodeVoltages: { 0: 0 },
        componentTelemetry: {},
        converged: true,
        iterations: 1,
        singularMatrix: false,
      }
    }

    const nOf = (compId: string, pinId: string): number =>
      netlist.pinToNode[pinKey(compId, pinId)] ?? -1

    const vSources: VSourceEntry[] = []
    const addVSource = (compId: string, pinA: number, pinB: number, voltage: number, rSeries = 0) => {
      if (pinA < 0 || pinB < 0 || pinA === pinB) return
      vSources.push({ compId, pinA, pinB, voltage, rSeries, branchIdx: numNodes + vSources.length })
    }

    const opAmps: { comp: PlacedComponent; gain: number; vSat: number }[] = []
    let hasNonlinear = false

    // Pass 1: Collect independent voltage sources, sensor drivers, logic drivers, MCUs & Op-Amps
    for (const comp of components) {
      const def = getComponentDef(comp.kind)
      const m = def.simModel ?? { type: 'resistor' as const, ohms: 10000 }

      if (m.type === 'vsource') {
        const v = m.propKey ? Number(comp.props[m.propKey] ?? m.voltage ?? 5) : Number(m.voltage ?? comp.props.voltage ?? 5)
        const negPin = def.pins.some((p) => p.id === 'neg') ? nOf(comp.id, 'neg') : 0
        addVSource(comp.id, nOf(comp.id, 'pos'), negPin, v, m.rSeries ?? 0)
      } else if (m.type === 'ac_source') {
        addVSource(comp.id, nOf(comp.id, 'pos'), nOf(comp.id, 'neg'), evalAcSource(comp, timeSec))
      } else if (m.type === 'pulse') {
        const freq = Math.max(0.1, Number(comp.props.freqHz ?? m.freqHz ?? 2))
        const duty = Math.max(0.05, Math.min(0.95, Number(comp.props.duty ?? m.duty ?? 0.5)))
        const phase = (timeSec * freq) % 1
        const v = phase < duty ? (m.vHigh ?? 5) : 0
        const negPin = def.pins.some((p) => p.id === 'neg') ? nOf(comp.id, 'neg') : 0
        const outPin = def.pins.some((p) => p.id === 'out') ? 'out' : 'pos'
        addVSource(comp.id, nOf(comp.id, outPin), negPin, v, 25)
      } else if (m.type === 'sensor_analog') {
        const raw = Number(comp.props[m.propKey] ?? comp.props.value ?? (m.minIn + m.maxIn) / 2)
        const norm = Math.max(0, Math.min(1, (raw - m.minIn) / Math.max(1e-6, m.maxIn - m.minIn)))
        const eff = m.invert ? 1 - norm : norm
        const vOut = m.minV + eff * (m.maxV - m.minV)
        const outId = m.outPin ?? 'out'
        const outNode = nOf(comp.id, outId)
        if (outNode > 0) addVSource(comp.id, outNode, 0, vOut, 100)
      } else if (m.type === 'sensor_digital') {
        const isActive = Boolean(comp.props[m.propKey] ?? comp.props.active)
        const outId = m.outPin ?? 'out'
        const outNode = nOf(comp.id, outId)
        if (outNode > 0) addVSource(comp.id, outNode, 0, isActive ? (m.vHigh ?? 5) : 0, 50)
      } else if (m.type === 'hcsr04') {
        const echoNode = nOf(comp.id, 'ECHO')
        const vccNode = nOf(comp.id, 'VCC')
        if (echoNode > 0 && vccNode >= 0) {
          const distCm = Math.max(2, Math.min(400, Number(comp.props.distanceCm ?? 42)))
          const pulseRatio = Math.min(0.85, Math.max(0.05, distCm / 200))
          const frame = (timeSec * 10) % 1
          addVSource(comp.id, echoNode, 0, frame < pulseRatio ? 5.0 : 0.0, 40)
        }
      } else if (m.type === 'logic_gate') {
        const aHi = (this.lastVoltages.get(nOf(comp.id, 'a')) ?? 0) > 2.5
        const bHi = (this.lastVoltages.get(nOf(comp.id, 'b')) ?? 0) > 2.5
        let outHi = false
        if (m.op === 'AND') outHi = aHi && bHi
        else if (m.op === 'OR') outHi = aHi || bHi
        else if (m.op === 'NOT') outHi = !aHi
        else if (m.op === 'NAND') outHi = !(aHi && bHi)
        else if (m.op === 'NOR') outHi = !(aHi || bHi)
        else if (m.op === 'XOR') outHi = aHi !== bHi
        else if (m.op === 'XNOR') outHi = aHi === bHi
        const yNode = nOf(comp.id, 'y')
        if (yNode > 0) addVSource(comp.id, yNode, 0, outHi ? 5.0 : 0.0, 50)
      } else if (m.type === 'mcu') {
        const vcc = Number(comp.props.vcc ?? m.vcc ?? 5)
        const p5 = nOf(comp.id, '5V')
        if (p5 > 0) addVSource(comp.id, p5, 0, 5, 0.2)
        const p3 = nOf(comp.id, '3V3')
        if (p3 > 0) addVSource(comp.id, p3, 0, 3.3, 0.2)
        const p3m = nOf(comp.id, '3V')
        if (p3m > 0) addVSource(comp.id, p3m, 0, 3.3, 0.2)
        const pg = nOf(comp.id, 'GND')
        if (pg > 0) addVSource(comp.id, pg, 0, 0, 0.05)

        const pinMap = mcuPins?.[comp.id]
        if (pinMap) {
          for (const [pid, state] of Object.entries(pinMap)) {
            if (state.mode !== 'OUTPUT') continue
            const pNode = nOf(comp.id, pid)
            if (pNode > 0) {
              const targetV = Number.isFinite(state.voltage) ? state.voltage : state.value * vcc
              addVSource(comp.id, pNode, 0, targetV, 25)
            }
          }
        }
      } else if (m.type === 'opamp') {
        hasNonlinear = true
        opAmps.push({
          comp,
          gain: Math.max(100, Number(comp.props.gain ?? m.gain ?? 100000)),
          vSat: Math.max(3, Number(comp.props.vSat ?? m.vSat ?? 13.5)),
        })
      } else if (
        m.type === 'diode' ||
        m.type === 'zener' ||
        m.type === 'led' ||
        m.type === 'rgb_led' ||
        m.type === 'bjt_npn' ||
        m.type === 'bjt_pnp' ||
        m.type === 'mosfet_n' ||
        m.type === 'mosfet_p'
      ) {
        hasNonlinear = true
      }
    }

    const opAmpBranchStart = numNodes + vSources.length
    const totalDim = numNodes + vSources.length + opAmps.length

    const xVec = new Float64Array(totalDim)
    for (const [nid, row] of nodeToRow.entries()) {
      xVec[row] = this.lastVoltages.get(nid) ?? 0
    }
    const vAt = (x: Float64Array, nid: number): number => {
      if (nid <= 0) return 0
      const row = nodeToRow.get(nid)
      return row === undefined ? 0 : x[row]
    }

    const maxIters = hasNonlinear ? 30 : 1
    let converged = false
    let iterations = 0
    let singular = false
    let sol: Float64Array | null = null

    for (let iter = 0; iter < maxIters; iter++) {
      iterations = iter + 1
      const A: Float64Array[] = Array.from({ length: totalDim }, () => new Float64Array(totalDim))
      const b = new Float64Array(totalDim)

      const stampG = (n1: number, n2: number, g: number) => {
        const r1 = nodeToRow.get(n1)
        const r2 = nodeToRow.get(n2)
        if (r1 !== undefined) A[r1][r1] += g
        if (r2 !== undefined) A[r2][r2] += g
        if (r1 !== undefined && r2 !== undefined) {
          A[r1][r2] -= g
          A[r2][r1] -= g
        }
      }
      const stampI = (nFrom: number, nTo: number, iVal: number) => {
        const r1 = nodeToRow.get(nFrom)
        const r2 = nodeToRow.get(nTo)
        if (r1 !== undefined) b[r1] -= iVal
        if (r2 !== undefined) b[r2] += iVal
      }

      for (let r = 0; r < numNodes; r++) A[r][r] += G_MIN

      for (const vs of vSources) {
        const rA = nodeToRow.get(vs.pinA)
        const rB = nodeToRow.get(vs.pinB)
        const k = vs.branchIdx
        if (rA !== undefined) {
          A[rA][k] += 1
          A[k][rA] += 1
        }
        if (rB !== undefined) {
          A[rB][k] -= 1
          A[k][rB] -= 1
        }
        if (vs.rSeries > 0) A[k][k] -= vs.rSeries
        b[k] += vs.voltage
      }

      for (const comp of components) {
        const def = getComponentDef(comp.kind)
        const m = def.simModel ?? { type: 'resistor' as const, ohms: 10000 }
        switch (m.type) {
          case 'resistor': {
            const rawR = m.propKey ? Number(comp.props[m.propKey] ?? m.ohms ?? 220) : Number(m.ohms ?? 220)
            stampG(nOf(comp.id, 'a'), nOf(comp.id, 'b'), 1 / Math.max(0.05, rawR))
            break
          }
          case 'ldr': {
            stampG(nOf(comp.id, 'a'), nOf(comp.id, 'b'), 1 / ldrResistance(Number(comp.props.lightPct ?? 60)))
            break
          }
          case 'ntc': {
            stampG(
              nOf(comp.id, 'a'),
              nOf(comp.id, 'b'),
              1 / ntcResistance(Number(comp.props.tempC ?? 25), m.r0, m.beta),
            )
            break
          }
          case 'switch': {
            stampG(nOf(comp.id, 'a'), nOf(comp.id, 'b'), comp.props.closed ? 1 / 0.05 : 1e-10)
            break
          }
          case 'potentiometer': {
            const total = Math.max(10, Number(comp.props.totalR ?? 10000))
            const pos = Math.max(0.01, Math.min(0.99, Number(comp.props.position ?? 50) / 100))
            stampG(nOf(comp.id, 'a'), nOf(comp.id, 'wiper'), 1 / (total * pos))
            stampG(nOf(comp.id, 'wiper'), nOf(comp.id, 'b'), 1 / (total * (1 - pos)))
            break
          }
          case 'capacitor': {
            const C = Math.max(1e-12, Number(comp.props.capacitanceUf ?? m.uf ?? 1) * 1e-6)
            const prev = this.companions.get(comp.id) ?? { prevV: 0, prevI: 0 }
            const gEq = C / safeDt
            stampG(nOf(comp.id, 'a'), nOf(comp.id, 'b'), gEq)
            stampI(nOf(comp.id, 'a'), nOf(comp.id, 'b'), -gEq * prev.prevV)
            break
          }
          case 'inductor': {
            const L = Math.max(1e-9, Number(comp.props.inductanceMh ?? m.mh ?? 10) * 1e-3)
            const prev = this.companions.get(comp.id) ?? { prevV: 0, prevI: 0 }
            stampG(nOf(comp.id, 'a'), nOf(comp.id, 'b'), safeDt / L)
            stampI(nOf(comp.id, 'a'), nOf(comp.id, 'b'), prev.prevI)
            break
          }
          case 'diode': {
            const na = nOf(comp.id, 'anode')
            const nk = nOf(comp.id, 'cathode')
            const vd = vAt(xVec, na) - vAt(xVec, nk)
            const { id, gd } = diodeEval(vd, m.isVal ?? 2.52e-9, m.nVt ?? 1.752 * VT)
            stampG(na, nk, gd)
            stampI(na, nk, id - gd * vd)
            break
          }
          case 'zener': {
            const na = nOf(comp.id, 'anode')
            const nk = nOf(comp.id, 'cathode')
            const vz = Math.max(1.2, Number(comp.props.vz ?? m.vz ?? 5.1))
            const vd = vAt(xVec, na) - vAt(xVec, nk)
            const fwd = diodeEval(vd, 2.52e-9, 1.752 * VT)
            const rev = diodeEval(-vd - vz, 1e-12, 1.5 * VT)
            stampG(na, nk, fwd.gd + rev.gd)
            stampI(na, nk, fwd.id - rev.id - (fwd.gd + rev.gd) * vd)
            break
          }
          case 'led': {
            const na = nOf(comp.id, 'anode')
            const nk = nOf(comp.id, 'cathode')
            const { is, nVt } = ledParams(String(comp.props.color ?? m.color ?? '#ef4444'))
            const vd = vAt(xVec, na) - vAt(xVec, nk)
            const { id, gd } = diodeEval(vd, is, nVt)
            stampG(na, nk, gd)
            stampI(na, nk, id - gd * vd)
            break
          }
          case 'rgb_led': {
            const nk = nOf(comp.id, 'cathode')
            for (const [pin, col] of [['r', '#ef4444'], ['g', '#10b981'], ['b', '#3b82f6']] as const) {
              const na = nOf(comp.id, pin)
              const { is, nVt } = ledParams(col)
              const vd = vAt(xVec, na) - vAt(xVec, nk)
              const { id, gd } = diodeEval(vd, is, nVt)
              stampG(na, nk, gd)
              stampI(na, nk, id - gd * vd)
            }
            break
          }
          case 'bjt_npn': {
            const nb = nOf(comp.id, 'base')
            const nc = nOf(comp.id, 'collector')
            const ne = nOf(comp.id, 'emitter')
            const beta = Math.max(10, Number(comp.props.beta ?? m.beta ?? 100))
            const vbe = vAt(xVec, nb) - vAt(xVec, ne)
            const vce = vAt(xVec, nc) - vAt(xVec, ne)
            const be = diodeEval(vbe, 1e-14, 1.4 * VT)
            stampG(nb, ne, be.gd)
            stampI(nb, ne, be.id - be.gd * vbe)
            const satFactor = vce > 0 ? Math.tanh(vce / 0.25) : 0
            const ic = Math.max(0, beta * be.id * satFactor)
            const gm = beta * be.gd * satFactor
            const gce = 1e-5 + (vce <= 0.25 && be.id > 1e-6 ? beta * be.id * 2 : 0)
            stampG(nc, ne, gce)
            stampI(nc, ne, ic - gm * vbe - gce * vce)
            const rc = nodeToRow.get(nc), re = nodeToRow.get(ne), rb = nodeToRow.get(nb)
            if (rc !== undefined && rb !== undefined) A[rc][rb] += gm
            if (rc !== undefined && re !== undefined) A[rc][re] -= gm
            if (re !== undefined && rb !== undefined) A[re][rb] -= gm
            if (re !== undefined) A[re][re] += gm
            break
          }
          case 'bjt_pnp': {
            const nb = nOf(comp.id, 'base')
            const nc = nOf(comp.id, 'collector')
            const ne = nOf(comp.id, 'emitter')
            const beta = Math.max(10, Number(comp.props.beta ?? m.beta ?? 100))
            const veb = vAt(xVec, ne) - vAt(xVec, nb)
            const eb = diodeEval(veb, 1e-14, 1.4 * VT)
            stampG(ne, nb, eb.gd)
            stampI(ne, nb, eb.id - eb.gd * veb)
            const vec = Math.max(0, vAt(xVec, ne) - vAt(xVec, nc))
            const gce = 1e-5 + (eb.id > 1e-6 && vec > 0.05 ? (beta * eb.id) / Math.max(0.2, vec) : 0)
            stampG(ne, nc, gce)
            break
          }
          case 'mosfet_n': {
            const vgs = vAt(xVec, nOf(comp.id, 'gate')) - vAt(xVec, nOf(comp.id, 'source'))
            const vth = Number(comp.props.vth ?? m.vth ?? 2.0)
            const rdsOn = Math.max(0.05, Number(comp.props.rdsOn ?? m.rdsOn ?? 0.05))
            stampG(
              nOf(comp.id, 'drain'),
              nOf(comp.id, 'source'),
              vgs > vth ? 1 / Math.max(rdsOn, 0.5 / Math.max(0.1, vgs - vth)) : 1e-9,
            )
            break
          }
          case 'mosfet_p': {
            const vsg = vAt(xVec, nOf(comp.id, 'source')) - vAt(xVec, nOf(comp.id, 'gate'))
            const vth = Number(comp.props.vth ?? m.vth ?? 2.0)
            const rdsOn = Math.max(0.05, Number(comp.props.rdsOn ?? m.rdsOn ?? 0.1))
            stampG(
              nOf(comp.id, 'source'),
              nOf(comp.id, 'drain'),
              vsg > vth ? 1 / Math.max(rdsOn, 0.5 / Math.max(0.1, vsg - vth)) : 1e-9,
            )
            break
          }
          case 'relay': {
            const R = Math.max(10, Number(comp.props.coilR ?? m.coilR ?? 70))
            const tripV = Number(comp.props.tripV ?? m.tripV ?? 3.0)
            const ca = nOf(comp.id, 'coil_a')
            const cb = nOf(comp.id, 'coil_b')
            stampG(ca, cb, 1 / R)
            const vCoil = Math.abs(vAt(xVec, ca) - vAt(xVec, cb))
            stampG(nOf(comp.id, 'com'), nOf(comp.id, 'no'), vCoil >= tripV ? 1 / 0.1 : 1e-10)
            break
          }
          default:
            break
        }
      }

      opAmps.forEach(({ comp, gain, vSat }, idx) => {
        const k = opAmpBranchStart + idx
        const np = nOf(comp.id, 'in_pos')
        const nn = nOf(comp.id, 'in_neg')
        const no = nOf(comp.id, 'out')
        const linearV = gain * (vAt(xVec, np) - vAt(xVec, nn))
        stampG(np, nn, 1e-9)
        const ro = nodeToRow.get(no)
        if (ro !== undefined) {
          A[ro][k] += 1
          A[k][ro] += 1
        }
        if (Math.abs(linearV) > vSat) {
          b[k] += Math.sign(linearV) * vSat
        } else {
          const rp = nodeToRow.get(np), rn = nodeToRow.get(nn)
          if (rp !== undefined) A[k][rp] -= gain
          if (rn !== undefined) A[k][rn] += gain
        }
      })

      sol = solveLinearSystem(A, b)
      if (!sol) {
        singular = true
        break
      }

      let maxDiff = 0
      for (let r = 0; r < numNodes; r++) {
        const damped = hasNonlinear && iter > 0 ? limitVd(sol[r], xVec[r], 0.8) : sol[r]
        maxDiff = Math.max(maxDiff, Math.abs(damped - xVec[r]))
        xVec[r] = damped
      }
      for (let r = numNodes; r < totalDim; r++) xVec[r] = sol[r]
      if (!hasNonlinear || maxDiff < 1e-4) {
        converged = true
        break
      }
    }

    if (singular || !sol) {
      return {
        timeSec,
        nodeVoltages: { 0: 0 },
        componentTelemetry: {},
        converged: false,
        iterations,
        singularMatrix: true,
        errorMessage: 'Singular matrix: check for ideal voltage source loops or short circuits.',
      }
    }

    const nodeVoltages: Record<number, number> = { 0: 0 }
    for (const [nid, row] of nodeToRow.entries()) {
      const v = Number.isFinite(xVec[row]) ? xVec[row] : 0
      nodeVoltages[nid] = v
      this.lastVoltages.set(nid, v)
    }

    const componentTelemetry: Record<string, ComponentTelemetry> = {}
    for (const comp of components) {
      const def = getComponentDef(comp.kind)
      const m = def.simModel ?? { type: 'resistor' as const, ohms: 10000 }
      const pvs: Record<string, number> = {}
      for (const p of def.pins) {
        const nid = netlist.pinToNode[pinKey(comp.id, p.id)]
        pvs[p.id] = nid !== undefined ? (nodeVoltages[nid] ?? 0) : 0
      }

      let currentMa = 0, powerMw = 0, voltageDrop = 0, overloaded = false, reversed = false, brightness = 0
      if (m.type === 'resistor') {
        const R = Math.max(0.05, Number(m.propKey ? (comp.props[m.propKey] ?? m.ohms ?? 220) : (m.ohms ?? 220)))
        voltageDrop = (pvs.a ?? 0) - (pvs.b ?? 0)
        currentMa = (voltageDrop / R) * 1000
        powerMw = voltageDrop * currentMa
        overloaded = def.prefix === 'R' && powerMw > Number(comp.props.wattage ?? 0.25) * 1000
      } else if (m.type === 'capacitor') {
        const C = Math.max(1e-12, Number(comp.props.capacitanceUf ?? m.uf ?? 1) * 1e-6)
        const prev = this.companions.get(comp.id) ?? { prevV: 0, prevI: 0 }
        voltageDrop = (pvs.a ?? 0) - (pvs.b ?? 0)
        const iA = (C / safeDt) * (voltageDrop - prev.prevV)
        this.companions.set(comp.id, { prevV: voltageDrop, prevI: iA })
        currentMa = iA * 1000
        powerMw = Math.abs(voltageDrop * currentMa)
      } else if (m.type === 'inductor') {
        const L = Math.max(1e-9, Number(comp.props.inductanceMh ?? m.mh ?? 10) * 1e-3)
        const prev = this.companions.get(comp.id) ?? { prevV: 0, prevI: 0 }
        voltageDrop = (pvs.a ?? 0) - (pvs.b ?? 0)
        const iA = prev.prevI + (safeDt / L) * voltageDrop
        this.companions.set(comp.id, { prevV: voltageDrop, prevI: iA })
        currentMa = iA * 1000
        powerMw = Math.abs(voltageDrop * currentMa)
      } else if (m.type === 'diode') {
        voltageDrop = (pvs.anode ?? 0) - (pvs.cathode ?? 0)
        const { id } = diodeEval(voltageDrop, m.isVal ?? 2.52e-9, m.nVt ?? 1.752 * VT)
        currentMa = id * 1000
        powerMw = Math.max(0, voltageDrop * currentMa)
        reversed = voltageDrop < -0.5
      } else if (m.type === 'led') {
        const { is, nVt } = ledParams(String(comp.props.color ?? m.color ?? '#ef4444'))
        voltageDrop = (pvs.anode ?? 0) - (pvs.cathode ?? 0)
        const { id } = diodeEval(voltageDrop, is, nVt)
        currentMa = id * 1000
        powerMw = Math.max(0, voltageDrop * currentMa)
        brightness = Math.max(0, Math.min(1, currentMa / 15))
        overloaded = currentMa > Number(comp.props.maxCurrentMa ?? 25)
        reversed = voltageDrop < -0.5
      } else if (m.type === 'vsource' || m.type === 'ac_source' || m.type === 'pulse') {
        const vs = vSources.find((v) => v.compId === comp.id)
        if (vs) {
          currentMa = -xVec[vs.branchIdx] * 1000
          voltageDrop = (pvs.pos ?? pvs.out ?? 0) - (pvs.neg ?? 0)
          powerMw = Math.abs(voltageDrop * currentMa)
        }
      } else if (m.type === 'sensor_analog' || m.type === 'sensor_digital') {
        voltageDrop = pvs[m.outPin ?? 'out'] ?? 0
      } else if (m.type === 'opamp') {
        voltageDrop = pvs.out ?? 0
      } else if (m.type === 'ldr') {
        voltageDrop = (pvs.a ?? 0) - (pvs.b ?? 0)
        currentMa = (voltageDrop / ldrResistance(Number(comp.props.lightPct ?? 60))) * 1000
      } else if (m.type === 'ntc') {
        voltageDrop = (pvs.a ?? 0) - (pvs.b ?? 0)
        currentMa = (voltageDrop / ntcResistance(Number(comp.props.tempC ?? 25), m.r0, m.beta)) * 1000
      }

      componentTelemetry[comp.id] = { currentMa, powerMw, voltageDrop, overloaded, reversed, brightness, pinVoltages: pvs }
    }

    return { timeSec, nodeVoltages, componentTelemetry, converged, iterations, singularMatrix: false }
  }
}
