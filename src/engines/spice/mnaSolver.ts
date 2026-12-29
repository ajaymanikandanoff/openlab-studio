import type {
  ComponentTelemetry,
  McuPinState,
  Netlist,
  PlacedComponent,
  SimulationResult,
} from '../../types'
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
const VT = 0.02585 // Thermal voltage at 300K

/** Estimate LED forward voltage parameters from color hex (exact Vf at ~15 mA) */
function ledParams(color: string): { is: number; nVt: number; vfNom: number } {
  switch (color.toLowerCase()) {
    case '#3b82f6':
      return { is: 1e-14, nVt: 0.107, vfNom: 3.0 }
    case '#f8fafc':
      return { is: 1e-14, nVt: 0.111, vfNom: 3.1 }
    case '#10b981':
      return { is: 1e-14, nVt: 0.075, vfNom: 2.1 }
    case '#f59e0b':
      return { is: 1e-14, nVt: 0.0715, vfNom: 2.0 }
    default: // red
      return { is: 1e-14, nVt: 0.068, vfNom: 1.9 }
  }
}

/** Shockley diode current and derivative with smooth linear continuation above vLim to prevent overflow */
function diodeEval(vd: number, isVal: number, nVt: number): { id: number; gd: number } {
  const vCrit = Math.min(4.0, nVt * Math.log(1e-2 / isVal + 1) + 0.3)
  const vClamped = Math.max(-50, vd)
  if (vClamped > vCrit) {
    const expCrit = Math.exp(vCrit / nVt)
    const idCrit = isVal * (expCrit - 1)
    const gdCrit = (isVal / nVt) * expCrit
    return {
      id: idCrit + gdCrit * (vClamped - vCrit),
      gd: Math.max(G_MIN, gdCrit),
    }
  }
  const expV = Math.exp(vClamped / nVt)
  const id = isVal * (expV - 1)
  const gd = (isVal / nVt) * expV
  return { id, gd: Math.max(G_MIN, gd) }
}

/** Soft limiter for Newton-Raphson step stability across PN junctions */
function limitVd(vNew: number, vOld: number, vMaxStep = 0.35): number {
  const delta = vNew - vOld
  if (Math.abs(delta) <= vMaxStep) return vNew
  return vOld + Math.sign(delta) * vMaxStep
}

/** Solve A * x = b via Gaussian elimination with partial pivoting */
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
    if (maxVal < 1e-13 || !Number.isFinite(maxVal)) {
      return null
    }
    if (pivotRow !== col) {
      const tmpRow = M[col]
      M[col] = M[pivotRow]
      M[pivotRow] = tmpRow
      const tmpVal = rhs[col]
      rhs[col] = rhs[pivotRow]
      rhs[pivotRow] = tmpVal
    }
    const pivot = M[col][col]
    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col] / pivot
      if (factor === 0) continue
      M[row][col] = 0
      for (let k = col + 1; k < n; k++) {
        M[row][k] -= factor * M[col][k]
      }
      rhs[row] -= factor * rhs[col]
    }
  }

  const x = new Float64Array(n)
  for (let row = n - 1; row >= 0; row--) {
    let sum = rhs[row]
    for (let k = row + 1; k < n; k++) {
      sum -= M[row][k] * x[k]
    }
    const diag = M[row][row]
    if (Math.abs(diag) < 1e-13) return null
    x[row] = sum / diag
  }
  return x
}

/** Evaluate AC source instantaneous voltage */
export function evalAcSource(comp: PlacedComponent, timeSec: number): number {
  const amp = Number(comp.props.amplitude ?? 5)
  const freq = Math.max(0.01, Number(comp.props.frequency ?? 100))
  const offset = Number(comp.props.offset ?? 0)
  const waveform = String(comp.props.waveform ?? 'sine')
  const phase = (timeSec * freq) % 1
  if (waveform === 'square') {
    return offset + (phase < 0.5 ? amp : -amp)
  }
  if (waveform === 'triangle') {
    const tri = phase < 0.5 ? 4 * phase - 1 : 3 - 4 * phase
    return offset + amp * tri
  }
  return offset + amp * Math.sin(2 * Math.PI * freq * timeSec)
}

/** Map LDR ambient light % -> physical resistance Ω */
export function ldrResistance(lightPct: number): number {
  const clamped = Math.max(0, Math.min(100, lightPct))
  // Dark ~100kΩ, Bright ~400Ω (log curve)
  return 100000 * Math.pow(0.004, clamped / 100)
}

/** Map NTC thermistor temp °C -> resistance Ω (Beta = 3950) */
export function ntcResistance(tempC: number): number {
  const tK = Math.max(220, tempC + 273.15)
  const t0 = 298.15
  const r0 = 10000
  const beta = 3950
  return r0 * Math.exp(beta * (1 / tK - 1 / t0))
}

interface VSourceEntry {
  compId: string
  pinA: number
  pinB: number
  voltage: number
  rSeries: number
  branchIdx: number
  label?: string
}

/**
 * Pure TypeScript Modified Nodal Analysis (MNA) SPICE solver.
 * Supports: DC, AC (sine/square/triangle), transient capacitors & inductors (Backward Euler),
 * nonlinear diodes/LEDs/Zeners/BJTs/MOSFETs (Newton-Raphson), LM741 op-amps, CMOS gates, and MCU pin drivers.
 */
export class MnaSpiceSolver implements SpiceSolverAdapter {
  readonly name = 'OpenLab MNA Solver (TS)'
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

    // Collect distinct non-ground node indices and map them to compact 0..numNodes-1 matrix rows
    const nodeIds = new Set<number>()
    for (const nodeId of Object.values(netlist.pinToNode)) {
      if (nodeId !== 0) nodeIds.add(nodeId)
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

    // Collect independent voltage sources (assigned MNA branch current rows)
    const vSources: VSourceEntry[] = []
    const addVSource = (
      compId: string,
      pinA: number,
      pinB: number,
      voltage: number,
      rSeries = 0,
      label?: string,
    ) => {
      if (pinA < 0 || pinB < 0 || pinA === pinB) return
      vSources.push({
        compId,
        pinA,
        pinB,
        voltage,
        rSeries,
        branchIdx: numNodes + vSources.length,
        label,
      })
    }

    for (const comp of components) {
      if (comp.kind === 'dc_source' || comp.kind === 'lab_supply') {
        addVSource(comp.id, nOf(comp.id, 'pos'), nOf(comp.id, 'neg'), Number(comp.props.voltage ?? 5))
      } else if (comp.kind === 'battery') {
        addVSource(
          comp.id,
          nOf(comp.id, 'pos'),
          nOf(comp.id, 'neg'),
          Number(comp.props.voltage ?? 9),
          Number(comp.props.internalR ?? 1.5),
        )
      } else if (comp.kind === 'ac_source') {
        addVSource(comp.id, nOf(comp.id, 'pos'), nOf(comp.id, 'neg'), evalAcSource(comp, timeSec))
      } else if (
        comp.kind === 'arduino_uno' ||
        comp.kind === 'arduino_nano' ||
        comp.kind === 'arduino_mega' ||
        comp.kind === 'esp32' ||
        comp.kind === 'microbit'
      ) {
        const vcc = Number(comp.props.vcc ?? (comp.kind === 'esp32' || comp.kind === 'microbit' ? 3.3 : 5))
        // Supply rails referenced to node 0 (only when connected to other components)
        const p5 = nOf(comp.id, '5V')
        if (p5 > 0) addVSource(comp.id, p5, 0, 5, 0.2, '5V')
        const p3 = nOf(comp.id, '3V3')
        if (p3 > 0) addVSource(comp.id, p3, 0, 3.3, 0.2, '3V3')
        const p3m = nOf(comp.id, '3V')
        if (p3m > 0) addVSource(comp.id, p3m, 0, 3.3, 0.2, '3V')
        const pg = nOf(comp.id, 'GND')
        if (pg > 0) addVSource(comp.id, pg, 0, 0, 0.05, 'GND')

        // Active MCU output pins driven by firmware orchestrator
        const pinMap = mcuPins?.[comp.id]
        if (pinMap) {
          for (const [pid, state] of Object.entries(pinMap)) {
            if (state.mode !== 'OUTPUT') continue
            const pNode = nOf(comp.id, pid)
            if (pNode > 0) {
              const targetV = Number.isFinite(state.voltage) ? state.voltage : state.value * vcc
              // ATmega328P pin driver output impedance ≈ 25Ω
              addVSource(comp.id, pNode, 0, targetV, 25, pid)
            }
          }
        }
      } else if (comp.kind === 'hcsr04') {
        // Behavioral ultrasonic echo pulse driven by target distance slider
        const echoNode = nOf(comp.id, 'ECHO')
        const vccNode = nOf(comp.id, 'VCC')
        if (echoNode > 0 && vccNode >= 0) {
          const distCm = Math.max(2, Math.min(400, Number(comp.props.distanceCm ?? 42)))
          // Echo pulse width = distance * 58µs scaled visually into a periodic 50ms frame
          const pulseRatio = Math.min(0.85, Math.max(0.05, distCm / 200))
          const frame = (timeSec * 10) % 1
          const vEcho = frame < pulseRatio ? 5.0 : 0.0
          addVSource(comp.id, echoNode, 0, vEcho, 40, 'ECHO')
        }
      } else if (
        comp.kind === 'gate_and' ||
        comp.kind === 'gate_or' ||
        comp.kind === 'gate_not' ||
        comp.kind === 'gate_nand' ||
        comp.kind === 'gate_xor'
      ) {
        const va = this.lastVoltages.get(nOf(comp.id, 'a')) ?? 0
        const vb = this.lastVoltages.get(nOf(comp.id, 'b')) ?? 0
        const aHi = va > 2.5
        const bHi = vb > 2.5
        let outHi = false
        if (comp.kind === 'gate_and') outHi = aHi && bHi
        if (comp.kind === 'gate_or') outHi = aHi || bHi
        if (comp.kind === 'gate_not') outHi = !aHi
        if (comp.kind === 'gate_nand') outHi = !(aHi && bHi)
        if (comp.kind === 'gate_xor') outHi = aHi !== bHi
        const yNode = nOf(comp.id, 'y')
        if (yNode > 0) addVSource(comp.id, yNode, 0, outHi ? 5.0 : 0.0, 50, 'Y')
      }
    }

    // Track Op-Amps as ideal clamped VCVS branch entries
    const opAmps = components.filter((c) => c.kind === 'opamp')
    const opAmpBranchStart = numNodes + vSources.length
    const totalDim = numNodes + vSources.length + opAmps.length

    // Initial guess from previous time step (warm start helps Newton-Raphson converge fast)
    const xVec = new Float64Array(totalDim)
    for (const [nid, row] of nodeToRow.entries()) {
      xVec[row] = this.lastVoltages.get(nid) ?? 0
    }

    const vAt = (x: Float64Array, nid: number): number => {
      if (nid <= 0) return 0
      const row = nodeToRow.get(nid)
      return row === undefined ? 0 : x[row]
    }

    const hasNonlinear = components.some(
      (c) =>
        c.kind === 'diode' ||
        c.kind === 'zener' ||
        c.kind === 'led' ||
        c.kind === 'rgb_led' ||
        c.kind === 'bjt_npn' ||
        c.kind === 'mosfet_n' ||
        c.kind === 'opamp',
    )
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

      // Tiny shunt conductance to GND prevents singular matrix on isolated passive nodes
      // while leaving true circuit voltages unaltered to <1e-6% error.
      for (let r = 0; r < numNodes; r++) {
        A[r][r] += G_MIN
      }

      // Stamp independent voltage sources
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
        if (vs.rSeries > 0) {
          A[k][k] -= vs.rSeries
        }
        b[k] += vs.voltage
      }

      // Stamp passive, reactive, electromechanical, sensor & nonlinear elements
      for (const comp of components) {
        switch (comp.kind) {
          case 'resistor': {
            const R = Math.max(0.05, Number(comp.props.resistance ?? 220))
            stampG(nOf(comp.id, 'a'), nOf(comp.id, 'b'), 1 / R)
            break
          }
          case 'buzzer': {
            const R = Math.max(10, Number(comp.props.resistance ?? 120))
            stampG(nOf(comp.id, 'a'), nOf(comp.id, 'b'), 1 / R)
            break
          }
          case 'dc_motor': {
            const R = Math.max(0.5, Number(comp.props.windingR ?? 12))
            stampG(nOf(comp.id, 'a'), nOf(comp.id, 'b'), 1 / R)
            break
          }
          case 'ldr': {
            const R = ldrResistance(Number(comp.props.lightPct ?? 60))
            stampG(nOf(comp.id, 'a'), nOf(comp.id, 'b'), 1 / R)
            break
          }
          case 'thermistor': {
            const R = ntcResistance(Number(comp.props.tempC ?? 25))
            stampG(nOf(comp.id, 'a'), nOf(comp.id, 'b'), 1 / R)
            break
          }
          case 'pushbutton':
          case 'switch': {
            const closed = Boolean(comp.props.closed)
            stampG(nOf(comp.id, 'a'), nOf(comp.id, 'b'), closed ? 1 / 0.05 : 1e-10)
            break
          }
          case 'potentiometer': {
            const total = Math.max(10, Number(comp.props.totalR ?? 10000))
            const pos = Math.max(0.01, Math.min(0.99, Number(comp.props.position ?? 50) / 100))
            const r1 = total * pos
            const r2 = total * (1 - pos)
            stampG(nOf(comp.id, 'a'), nOf(comp.id, 'wiper'), 1 / r1)
            stampG(nOf(comp.id, 'wiper'), nOf(comp.id, 'b'), 1 / r2)
            break
          }
          case 'capacitor': {
            const C = Math.max(1e-12, Number(comp.props.capacitanceUf ?? 1) * 1e-6)
            const prev = this.companions.get(comp.id) ?? { prevV: 0, prevI: 0 }
            const gEq = C / safeDt
            const iEq = -gEq * prev.prevV
            const na = nOf(comp.id, 'a')
            const nb = nOf(comp.id, 'b')
            stampG(na, nb, gEq)
            stampI(na, nb, iEq)
            break
          }
          case 'inductor': {
            const L = Math.max(1e-9, Number(comp.props.inductanceMh ?? 10) * 1e-3)
            const prev = this.companions.get(comp.id) ?? { prevV: 0, prevI: 0 }
            const gEq = safeDt / L
            const iEq = prev.prevI
            const na = nOf(comp.id, 'a')
            const nb = nOf(comp.id, 'b')
            stampG(na, nb, gEq)
            stampI(na, nb, iEq)
            break
          }
          case 'diode': {
            const na = nOf(comp.id, 'anode')
            const nk = nOf(comp.id, 'cathode')
            const vd = vAt(xVec, na) - vAt(xVec, nk)
            const { id, gd } = diodeEval(vd, 2.52e-9, 1.752 * VT)
            const iEq = id - gd * vd
            stampG(na, nk, gd)
            stampI(na, nk, iEq)
            break
          }
          case 'zener': {
            const na = nOf(comp.id, 'anode')
            const nk = nOf(comp.id, 'cathode')
            const vz = Math.max(1.2, Number(comp.props.vz ?? 5.1))
            const vd = vAt(xVec, na) - vAt(xVec, nk)
            const fwd = diodeEval(vd, 2.52e-9, 1.752 * VT)
            const rev = diodeEval(-vd - vz, 1e-12, 1.5 * VT)
            const id = fwd.id - rev.id
            const gd = fwd.gd + rev.gd
            const iEq = id - gd * vd
            stampG(na, nk, gd)
            stampI(na, nk, iEq)
            break
          }
          case 'led': {
            const na = nOf(comp.id, 'anode')
            const nk = nOf(comp.id, 'cathode')
            const { is, nVt } = ledParams(String(comp.props.color ?? '#ef4444'))
            const vd = vAt(xVec, na) - vAt(xVec, nk)
            const { id, gd } = diodeEval(vd, is, nVt)
            const iEq = id - gd * vd
            stampG(na, nk, gd)
            stampI(na, nk, iEq)
            break
          }
          case 'rgb_led': {
            const nk = nOf(comp.id, 'cathode')
            const channels: [string, string][] = [
              ['r', '#ef4444'],
              ['g', '#10b981'],
              ['b', '#3b82f6'],
            ]
            for (const [pin, col] of channels) {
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
            const beta = Math.max(10, Number(comp.props.beta ?? 100))
            const vbe = vAt(xVec, nb) - vAt(xVec, ne)
            const vce = vAt(xVec, nc) - vAt(xVec, ne)
            const be = diodeEval(vbe, 1e-14, 1.4 * VT)
            // Base-emitter diode
            stampG(nb, ne, be.gd)
            stampI(nb, ne, be.id - be.gd * vbe)
            // Simplified collector current source with saturation roll-off
            const satFactor = vce > 0 ? Math.tanh(vce / 0.25) : 0
            const ic = Math.max(0, beta * be.id * satFactor)
            const gm = beta * be.gd * satFactor
            const gce = 1e-5 + (vce <= 0.25 && be.id > 1e-6 ? beta * be.id * 2 : 0)
            // Stamp linearised Ic(vbe, vce)
            const iEq = ic - gm * vbe - gce * vce
            stampG(nc, ne, gce)
            stampI(nc, ne, iEq)
            // Transconductance coupling Vb/Ve -> Ic
            const rc = nodeToRow.get(nc)
            const re = nodeToRow.get(ne)
            const rb = nodeToRow.get(nb)
            if (rc !== undefined && rb !== undefined) A[rc][rb] += gm
            if (rc !== undefined && re !== undefined) A[rc][re] -= gm
            if (re !== undefined && rb !== undefined) A[re][rb] -= gm
            if (re !== undefined) A[re][re] += gm
            break
          }
          case 'mosfet_n': {
            const ng = nOf(comp.id, 'gate')
            const nd = nOf(comp.id, 'drain')
            const ns = nOf(comp.id, 'source')
            const vth = Number(comp.props.vth ?? 2.0)
            const rdsOn = Math.max(0.05, Number(comp.props.rdsOn ?? 0.05))
            const vgs = vAt(xVec, ng) - vAt(xVec, ns)
            const gds = vgs > vth ? 1 / Math.max(rdsOn, 0.5 / Math.max(0.1, vgs - vth)) : 1e-9
            stampG(nd, ns, gds)
            break
          }
          case 'relay': {
            const R = Math.max(10, Number(comp.props.coilR ?? 70))
            const ca = nOf(comp.id, 'coil_a')
            const cb = nOf(comp.id, 'coil_b')
            stampG(ca, cb, 1 / R)
            const vCoil = Math.abs(vAt(xVec, ca) - vAt(xVec, cb))
            stampG(nOf(comp.id, 'com'), nOf(comp.id, 'no'), vCoil >= 3.0 ? 1 / 0.1 : 1e-10)
            break
          }
          default:
            break
        }
      }

      // Stamp Op-Amps (linearized VCVS clamped smoothly to ±vSat)
      opAmps.forEach((op, idx) => {
        const k = opAmpBranchStart + idx
        const np = nOf(op.id, 'in_pos')
        const nn = nOf(op.id, 'in_neg')
        const no = nOf(op.id, 'out')
        const gain = Math.max(100, Number(op.props.gain ?? 100000))
        const vSat = Math.max(3, Number(op.props.vSat ?? 13.5))
        const vDiff = vAt(xVec, np) - vAt(xVec, nn)
        const linearV = gain * vDiff
        // High input impedance
        stampG(np, nn, 1e-9)
        const ro = nodeToRow.get(no)
        if (ro !== undefined) {
          A[ro][k] += 1
          A[k][ro] += 1
        }
        if (Math.abs(linearV) > vSat) {
          // Clamped to rail
          b[k] += Math.sign(linearV) * vSat
        } else {
          // Active linear region: Vout - gain*(Vp - Vn) = 0
          const rp = nodeToRow.get(np)
          const rn = nodeToRow.get(nn)
          if (rp !== undefined) A[k][rp] -= gain
          if (rn !== undefined) A[k][rn] += gain
        }
      })

      sol = solveLinearSystem(A, b)
      if (!sol) {
        singular = true
        break
      }

      // Check Newton-Raphson convergence
      let maxDiff = 0
      for (let r = 0; r < numNodes; r++) {
        const damped = hasNonlinear && iter > 0 ? limitVd(sol[r], xVec[r], 0.8) : sol[r]
        maxDiff = Math.max(maxDiff, Math.abs(damped - xVec[r]))
        xVec[r] = damped
      }
      for (let r = numNodes; r < totalDim; r++) {
        xVec[r] = sol[r]
      }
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

    // Extract node voltages
    const nodeVoltages: Record<number, number> = { 0: 0 }
    for (const [nid, row] of nodeToRow.entries()) {
      const v = Number.isFinite(xVec[row]) ? xVec[row] : 0
      nodeVoltages[nid] = v
      this.lastVoltages.set(nid, v)
    }

    // Update reactive companion histories for next time step
    const componentTelemetry: Record<string, ComponentTelemetry> = {}
    const getPinVoltages = (comp: PlacedComponent): Record<string, number> => {
      const map: Record<string, number> = {}
      for (const [pk, nid] of Object.entries(netlist.pinToNode)) {
        if (pk.startsWith(`${comp.id}:`)) {
          const pid = pk.slice(comp.id.length + 1)
          map[pid] = nodeVoltages[nid] ?? 0
        }
      }
      return map
    }

    for (const comp of components) {
      const pvs = getPinVoltages(comp)
      let currentMa = 0
      let powerMw = 0
      let voltageDrop = 0
      let overloaded = false
      let reversed = false
      let brightness = 0

      if (comp.kind === 'resistor' || comp.kind === 'buzzer') {
        const R = Math.max(0.05, Number(comp.props.resistance ?? 220))
        voltageDrop = (pvs.a ?? 0) - (pvs.b ?? 0)
        const iA = voltageDrop / R
        currentMa = iA * 1000
        powerMw = voltageDrop * iA * 1000
        const maxMw = Number(comp.props.wattage ?? 0.25) * 1000
        overloaded = comp.kind === 'resistor' && powerMw > maxMw
      } else if (comp.kind === 'ldr') {
        const R = ldrResistance(Number(comp.props.lightPct ?? 60))
        voltageDrop = (pvs.a ?? 0) - (pvs.b ?? 0)
        currentMa = (voltageDrop / R) * 1000
        powerMw = voltageDrop * currentMa
      } else if (comp.kind === 'thermistor') {
        const R = ntcResistance(Number(comp.props.tempC ?? 25))
        voltageDrop = (pvs.a ?? 0) - (pvs.b ?? 0)
        currentMa = (voltageDrop / R) * 1000
        powerMw = voltageDrop * currentMa
      } else if (comp.kind === 'dc_motor') {
        const R = Math.max(0.5, Number(comp.props.windingR ?? 12))
        voltageDrop = (pvs.a ?? 0) - (pvs.b ?? 0)
        currentMa = (voltageDrop / R) * 1000
        powerMw = voltageDrop * currentMa
      } else if (comp.kind === 'capacitor') {
        const C = Math.max(1e-12, Number(comp.props.capacitanceUf ?? 1) * 1e-6)
        const prev = this.companions.get(comp.id) ?? { prevV: 0, prevI: 0 }
        voltageDrop = (pvs.a ?? 0) - (pvs.b ?? 0)
        const iA = (C / safeDt) * (voltageDrop - prev.prevV)
        this.companions.set(comp.id, { prevV: voltageDrop, prevI: iA })
        currentMa = iA * 1000
        powerMw = Math.abs(voltageDrop * currentMa)
      } else if (comp.kind === 'inductor') {
        const L = Math.max(1e-9, Number(comp.props.inductanceMh ?? 10) * 1e-3)
        const prev = this.companions.get(comp.id) ?? { prevV: 0, prevI: 0 }
        voltageDrop = (pvs.a ?? 0) - (pvs.b ?? 0)
        const iA = prev.prevI + (safeDt / L) * voltageDrop
        this.companions.set(comp.id, { prevV: voltageDrop, prevI: iA })
        currentMa = iA * 1000
        powerMw = Math.abs(voltageDrop * currentMa)
      } else if (comp.kind === 'diode') {
        voltageDrop = (pvs.anode ?? 0) - (pvs.cathode ?? 0)
        const { id } = diodeEval(voltageDrop, 2.52e-9, 1.752 * VT)
        currentMa = id * 1000
        powerMw = Math.max(0, voltageDrop * currentMa)
        reversed = voltageDrop < -0.5
      } else if (comp.kind === 'led') {
        const { is, nVt } = ledParams(String(comp.props.color ?? '#ef4444'))
        voltageDrop = (pvs.anode ?? 0) - (pvs.cathode ?? 0)
        const { id } = diodeEval(voltageDrop, is, nVt)
        currentMa = id * 1000
        powerMw = Math.max(0, voltageDrop * currentMa)
        const maxMa = Number(comp.props.maxCurrentMa ?? 25)
        brightness = Math.max(0, Math.min(1, currentMa / 15))
        overloaded = currentMa > maxMa
        reversed = voltageDrop < -0.5
      } else if (comp.kind === 'dc_source' || comp.kind === 'ac_source' || comp.kind === 'battery' || comp.kind === 'lab_supply') {
        const vs = vSources.find((v) => v.compId === comp.id)
        if (vs) {
          currentMa = -xVec[vs.branchIdx] * 1000
          voltageDrop = (pvs.pos ?? 0) - (pvs.neg ?? 0)
          powerMw = Math.abs(voltageDrop * currentMa)
          overloaded = Math.abs(currentMa) > Number(comp.props.maxCurrent ?? comp.props.currentLimit ?? 2) * 1000
        }
      } else if (comp.kind === 'opamp') {
        voltageDrop = pvs.out ?? 0
      }

      componentTelemetry[comp.id] = {
        currentMa,
        powerMw,
        voltageDrop,
        overloaded,
        reversed,
        brightness,
        pinVoltages: pvs,
      }
    }

    return {
      timeSec,
      nodeVoltages,
      componentTelemetry,
      converged,
      iterations,
      singularMatrix: false,
    }
  }
}
