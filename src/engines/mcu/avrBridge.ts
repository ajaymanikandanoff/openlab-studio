import {
  CPU,
  AVRIOPort,
  AVRUSART,
  portBConfig,
  portDConfig,
  usart0Config,
  avrInstruction,
} from 'avr8js'

/**
 * Parse an Intel HEX string into a Uint16Array suitable for avr8js flash memory (ATmega328P = 32KB).
 */
export function parseIntelHex(hex: string): Uint16Array {
  const progBytes = new Uint8Array(32768)
  for (const rawLine of hex.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line.startsWith(':') || line.length < 11) continue
    const count = parseInt(line.slice(1, 3), 16)
    const addr = parseInt(line.slice(3, 7), 16)
    const type = parseInt(line.slice(7, 9), 16)
    if (type === 0) {
      for (let i = 0; i < count; i++) {
        progBytes[addr + i] = parseInt(line.slice(9 + i * 2, 11 + i * 2), 16)
      }
    } else if (type === 1) {
      break
    }
  }
  return new Uint16Array(progBytes.buffer)
}

/**
 * Cycle-accurate ATmega328P bridge powered by `avr8js` (MIT).
 * Allows optional Intel HEX binaries compiled via local `arduino-cli` / PlatformIO / WASM
 * to run natively inside OpenLab Studio and drive the MNA SPICE circuit pins.
 */
export class Avr8Bridge {
  readonly cpu: CPU
  readonly portB: AVRIOPort
  readonly portD: AVRIOPort
  readonly usart: AVRUSART
  private onPinChange?: (pin: string, high: boolean) => void
  private onSerialByte?: (ch: string) => void

  constructor(
    progData: Uint16Array = new Uint16Array(16384),
    onPinChange?: (pin: string, high: boolean) => void,
    onSerialByte?: (ch: string) => void,
  ) {
    this.cpu = new CPU(progData)
    this.portB = new AVRIOPort(this.cpu, portBConfig)
    this.portD = new AVRIOPort(this.cpu, portDConfig)
    this.usart = new AVRUSART(this.cpu, usart0Config, 16e6)
    this.onPinChange = onPinChange
    this.onSerialByte = onSerialByte

    // Wire PORTB5 (Arduino D13) listener
    this.portB.addListener(() => {
      const d13 = this.portB.pinState(5) === 1 // PinState.High
      this.onPinChange?.('D13', d13)
      const d11 = this.portB.pinState(3) === 1
      this.onPinChange?.('D11', d11)
    })

    // Wire USART TX byte callback
    this.usart.onByteTransmit = (value) => {
      this.onSerialByte?.(String.fromCharCode(value))
    }
  }

  /** Execute N ATmega328P instructions cleanly */
  runCycles(maxCycles = 50000): void {
    const target = this.cpu.cycles + maxCycles
    while (this.cpu.cycles < target) {
      avrInstruction(this.cpu)
      this.cpu.tick()
    }
  }

  reset(): void {
    this.cpu.reset()
  }
}

/**
 * Lightweight sketch parameter extractor so edits in Monaco / Blockly immediately
 * update live simulation timing without requiring a remote C++ compiler server.
 */
export function extractFirmwareParams(code: string): {
  blinkPeriodMs?: number
  pwmDutyPct?: number
} {
  const delayMatch = code.match(/(?:delay\s*\(\s*(\d+)\s*\)|time\.sleep(?:_ms)?\s*\(\s*([\d.]+)\s*\))/)
  let blinkPeriodMs: number | undefined
  if (delayMatch) {
    if (delayMatch[1]) blinkPeriodMs = Math.max(50, Math.min(3000, Number(delayMatch[1])))
    else if (delayMatch[2]) {
      const val = Number(delayMatch[2])
      blinkPeriodMs = val < 10 ? Math.max(50, Math.round(val * 1000)) : Math.max(50, val)
    }
  }
  const pwmMatch = code.match(/analogWrite\s*\(\s*\w+\s*,\s*(\d+)\s*\)/)
  let pwmDutyPct: number | undefined
  if (pwmMatch) {
    pwmDutyPct = Math.round((Math.max(0, Math.min(255, Number(pwmMatch[1]))) / 255) * 100)
  }
  return { blinkPeriodMs, pwmDutyPct }
}
