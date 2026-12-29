import type {
  DiagnosticMessage,
  FirmwareConfig,
  McuPinState,
  Netlist,
  PlacedComponent,
  ScopeSample,
  SerialEntry,
  SimulationResult,
  Wire,
  WireEndpoint,
} from '../types'
import { buildNetlist, pinKey } from './spice/netlist'
import { MnaSpiceSolver, type SpiceSolverAdapter } from './spice/mnaSolver'
import { runDiagnostics } from './spice/diagnostics'

export interface OrchestratorSnapshot {
  timeSec: number
  stepLatencyMs: number
  fps: number
  netlist: Netlist
  sim: SimulationResult
  diagnostics: DiagnosticMessage[]
  mcuPins: Record<string, Record<string, McuPinState>>
  scopeSamples: ScopeSample[]
  serialLogs: SerialEntry[]
}

/**
 * Single unified closed-loop simulation orchestrator coordinating:
 * Stage 1: Netlist & pin maps
 * Stage 2: MCU behavioral runtime (adapter point for Phase 3 avr8js/Blockly)
 * Stage 3: MNA SPICE transient matrix solver
 * Stage 4: Scope ring buffer, Serial log, and live diagnostics
 *
 * Heavy math runs decoupled from React state; UI consumes throttled snapshots.
 */
export class SimulationOrchestrator {
  private solver: SpiceSolverAdapter
  private rafId: number | null = null
  private lastWallMs = 0
  private lastUiEmitMs = 0
  private simTimeSec = 0
  private running = true
  private speed = 1.0
  private fps = 60
  private emaLatencyMs = 0.4
  private serialSeq = 1
  private lastBlinkHigh: boolean | null = null
  private lastEchoLogSec = -1

  private components: PlacedComponent[] = []
  private firmware: FirmwareConfig = {
    language: 'cpp',
    code: '',
    blinkPeriodMs: 500,
    pwmDutyPct: 100,
    echoEnabled: true,
  }
  private ch1Pin: WireEndpoint | null = null
  private ch2Pin: WireEndpoint | null = null

  private netlist: Netlist = buildNetlist([], [])
  private mcuPins: Record<string, Record<string, McuPinState>> = {}
  private lastResult: SimulationResult = {
    timeSec: 0,
    nodeVoltages: { 0: 0 },
    componentTelemetry: {},
    converged: true,
    iterations: 0,
    singularMatrix: false,
  }
  private diagnostics: DiagnosticMessage[] = []
  private scopeBuffer: ScopeSample[] = []
  private readonly maxScopeSamples = 800
  private serialLogs: SerialEntry[] = []
  private readonly maxSerialLogs = 120

  private listeners = new Set<(snap: OrchestratorSnapshot) => void>()

  constructor(solver: SpiceSolverAdapter = new MnaSpiceSolver()) {
    this.solver = solver
  }

  subscribe(listener: (snap: OrchestratorSnapshot) => void): () => void {
    this.listeners.add(listener)
    listener(this.getSnapshot())
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot(): OrchestratorSnapshot {
    return {
      timeSec: this.simTimeSec,
      stepLatencyMs: this.emaLatencyMs,
      fps: this.fps,
      netlist: this.netlist,
      sim: this.lastResult,
      diagnostics: this.diagnostics,
      mcuPins: this.mcuPins,
      scopeSamples: this.scopeBuffer.slice(),
      serialLogs: this.serialLogs,
    }
  }

  syncCircuit(
    components: PlacedComponent[],
    wires: Wire[],
    firmware: FirmwareConfig,
    ch1Pin: WireEndpoint | null,
    ch2Pin: WireEndpoint | null,
  ): void {
    this.components = components
    this.firmware = firmware
    this.ch1Pin = ch1Pin
    this.ch2Pin = ch2Pin
    this.netlist = buildNetlist(components, wires)
    // Run one immediate evaluation so canvas voltage colors & diagnostics update instantly
    this.runSubStep(0.0002, false)
    this.emit()
  }

  setRunning(running: boolean): void {
    this.running = running
    if (running) {
      this.lastWallMs = performance.now()
      this.ensureLoop()
    }
    this.emit()
  }

  setSpeed(speed: number): void {
    this.speed = Math.max(0.01, Math.min(5, speed))
  }

  reset(): void {
    this.simTimeSec = 0
    this.lastBlinkHigh = null
    this.lastEchoLogSec = -1
    this.scopeBuffer = []
    this.serialLogs = []
    this.pushSerial('sys', '[SYS] OpenLab MNA + Virtual MCU reset — 9600 baud ready')
    this.solver.reset()
    this.runSubStep(0.0002, true)
    this.emit()
  }

  stepOnce(dtSec = 0.005): void {
    this.runSubStep(dtSec, true)
    this.emit()
  }

  sendSerialRx(text: string): void {
    this.pushSerial('rx', `> ${text}`)
    const lower = text.trim().toLowerCase()
    if (lower === 'ping') {
      this.pushSerial('tx', 'PONG (MCU online)')
    } else if (lower === 'status') {
      const sr = this.components.find((c) => c.kind === 'hcsr04')
      const dist = sr ? Number(sr.props.distanceCm ?? 42) : null
      this.pushSerial(
        'tx',
        `t=${this.simTimeSec.toFixed(2)}s nodes=${this.netlist.nodeCount} ${dist !== null ? `HC-SR04=${dist}cm` : ''}`,
      )
    } else {
      this.pushSerial('tx', `echo: ${text}`)
    }
    this.emit()
  }

  start(): void {
    if (this.rafId !== null) return
    this.lastWallMs = performance.now()
    if (this.serialLogs.length === 0) {
      this.pushSerial('sys', '[SYS] OpenLab Studio v0.2 — MNA SPICE Engine ONLINE')
    }
    this.ensureLoop()
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
  }

  private pushSerial(direction: 'tx' | 'rx' | 'sys', text: string): void {
    this.serialLogs = [
      ...this.serialLogs.slice(-(this.maxSerialLogs - 1)),
      { id: this.serialSeq++, timeSec: this.simTimeSec, direction, text },
    ]
  }

  private updateMcuState(): { blinkChanged: boolean; blinkHigh: boolean } {
    const pins: Record<string, Record<string, McuPinState>> = {}
    const periodSec = Math.max(0.1, (this.firmware.blinkPeriodMs || 500) / 1000)
    const cyclePos = (this.simTimeSec % (periodSec * 2)) / periodSec
    const blinkHigh = cyclePos < 1.0
    const duty = Math.max(0, Math.min(1, (this.firmware.pwmDutyPct ?? 100) / 100))

    for (const comp of this.components) {
      if (
        comp.kind === 'arduino_uno' ||
        comp.kind === 'arduino_nano' ||
        comp.kind === 'arduino_mega' ||
        comp.kind === 'esp32' ||
        comp.kind === 'microbit'
      ) {
        const vcc = Number(comp.props.vcc ?? (comp.kind === 'esp32' || comp.kind === 'microbit' ? 3.3 : 5))
        const isHigh = blinkHigh
        const d13V = isHigh ? vcc : 0
        const pwmV = isHigh ? vcc * duty : 0
        if (comp.kind === 'esp32') {
          pins[comp.id] = {
            GPIO2: { mode: 'OUTPUT', value: isHigh ? 1 : 0, voltage: d13V },
            GPIO4: { mode: 'OUTPUT', value: isHigh ? duty : 0, voltage: pwmV },
          }
        } else if (comp.kind === 'microbit') {
          pins[comp.id] = {
            P0: { mode: 'OUTPUT', value: isHigh ? 1 : 0, voltage: d13V },
          }
        } else {
          pins[comp.id] = {
            D13: { mode: 'OUTPUT', value: isHigh ? 1 : 0, voltage: d13V },
            D11: { mode: 'OUTPUT', value: isHigh ? duty : 0, voltage: pwmV },
            D9: {
              mode: 'OUTPUT',
              value: (this.simTimeSec * 10) % 1 < 0.05 ? 1 : 0,
              voltage: (this.simTimeSec * 10) % 1 < 0.05 ? vcc : 0,
            },
          }
        }
      }
    }

    this.mcuPins = pins
    const blinkChanged = Object.keys(pins).length > 0 && this.lastBlinkHigh !== blinkHigh
    if (blinkChanged) {
      this.lastBlinkHigh = blinkHigh
    }
    return { blinkChanged, blinkHigh }
  }

  private runSubStep(dt: number, advanceTime: boolean): void {
    const t0 = performance.now()
    if (advanceTime) {
      this.simTimeSec += dt
    }
    const { blinkChanged, blinkHigh } = this.updateMcuState()
    this.lastResult = this.solver.step(
      this.components,
      this.netlist,
      dt,
      this.simTimeSec,
      this.mcuPins,
    )
    const elapsed = performance.now() - t0
    this.emaLatencyMs = this.emaLatencyMs * 0.85 + elapsed * 0.15

    // Log serial events AFTER solver step so LED current matches the new pin state
    if (advanceTime && blinkChanged) {
      const led = this.components.find((c) => c.kind === 'led')
      const ledTel = led ? this.lastResult.componentTelemetry[led.id] : undefined
      const iStr = ledTel ? `  I=${Math.max(0, ledTel.currentMa).toFixed(1)}mA` : ''
      this.pushSerial('tx', `D13 → ${blinkHigh ? 'HIGH (5.00V)' : 'LOW  (0.00V)'}${iStr}`)
    }
    if (advanceTime) {
      const sr = this.components.find((c) => c.kind === 'hcsr04')
      if (sr && this.firmware.echoEnabled && this.simTimeSec - this.lastEchoLogSec >= 1.5) {
        this.lastEchoLogSec = this.simTimeSec
        const dist = Number(sr.props.distanceCm ?? 42)
        const echoUs = Math.round(dist * 58)
        this.pushSerial('tx', `HC-SR04: ${dist} cm  (echo=${echoUs} µs)`)
      }
    }

    // Record real solved node voltages for Oscilloscope
    if (advanceTime) {
      const ch1Node = this.ch1Pin
        ? this.netlist.pinToNode[pinKey(this.ch1Pin.componentId, this.ch1Pin.pinId)]
        : undefined
      const ch2Node = this.ch2Pin
        ? this.netlist.pinToNode[pinKey(this.ch2Pin.componentId, this.ch2Pin.pinId)]
        : undefined
      const v1 = ch1Node !== undefined ? (this.lastResult.nodeVoltages[ch1Node] ?? 0) : 0
      const v2 = ch2Node !== undefined ? (this.lastResult.nodeVoltages[ch2Node] ?? 0) : 0
      this.scopeBuffer.push({ t: this.simTimeSec, ch1: v1, ch2: v2 })
      if (this.scopeBuffer.length > this.maxScopeSamples) {
        this.scopeBuffer.splice(0, this.scopeBuffer.length - this.maxScopeSamples)
      }
    }

    this.diagnostics = runDiagnostics(this.components, this.netlist, this.lastResult)
  }

  private ensureLoop(): void {
    if (this.rafId !== null) return
    const tick = (now: number) => {
      if (!this.running) {
        this.rafId = null
        return
      }
      const wallDt = Math.min(0.05, Math.max(0.001, (now - this.lastWallMs) / 1000))
      this.lastWallMs = now
      this.fps = Math.round(this.fps * 0.9 + (1 / wallDt) * 0.1)

      // Determine appropriate simulation time step based on highest AC frequency in circuit
      let maxAcFreq = 0
      for (const c of this.components) {
        if (c.kind === 'ac_source') {
          maxAcFreq = Math.max(maxAcFreq, Number(c.props.frequency ?? 100))
        }
      }
      // Run slow-enough visual step for high-freq AC so curves render smoothly on the scope
      const effectiveSpeed = maxAcFreq > 20 ? Math.min(this.speed, 0.02) : this.speed
      const totalDt = wallDt * effectiveSpeed
      const subSteps = maxAcFreq > 20 ? 4 : 2
      const subDt = totalDt / subSteps

      for (let i = 0; i < subSteps; i++) {
        this.runSubStep(subDt, true)
      }

      // Throttle React state emissions to ~25 Hz so the UI stays butter smooth
      if (now - this.lastUiEmitMs >= 40) {
        this.lastUiEmitMs = now
        this.emit()
      }

      this.rafId = requestAnimationFrame(tick)
    }
    this.rafId = requestAnimationFrame(tick)
  }

  private emit(): void {
    const snap = this.getSnapshot()
    for (const listener of this.listeners) {
      listener(snap)
    }
  }
}

export const orchestrator = new SimulationOrchestrator()
