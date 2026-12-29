export type EngineTab =
  | 'circuits'
  | 'code'
  | 'iot'
  | 'robotics'
  | 'arm'
  | 'pcb'
  | 'manuals'

export type CircuitViewMode = 'schematic' | 'breadboard'
export type RightPanelTab = 'inspector' | 'firmware' | 'mentor'
export type BottomDockTab = 'oscilloscope' | 'multimeter' | 'serial' | 'logic' | 'diagnostics'
export type ThemeMode = 'dark' | 'light'

export type ComponentCategory =
  | 'sources'
  | 'passives'
  | 'semiconductors'
  | 'logic'
  | 'electromechanical'
  | 'sensors'
  | 'mcus'

export type ComponentKind =
  | 'gnd'
  | 'dc_source'
  | 'ac_source'
  | 'battery'
  | 'lab_supply'
  | 'resistor'
  | 'capacitor'
  | 'inductor'
  | 'potentiometer'
  | 'diode'
  | 'zener'
  | 'led'
  | 'rgb_led'
  | 'bjt_npn'
  | 'mosfet_n'
  | 'opamp'
  | 'gate_and'
  | 'gate_or'
  | 'gate_not'
  | 'gate_nand'
  | 'gate_xor'
  | 'dff'
  | 'counter_4bit'
  | 'seven_seg'
  | 'pushbutton'
  | 'switch'
  | 'relay'
  | 'dc_motor'
  | 'servo'
  | 'buzzer'
  | 'hcsr04'
  | 'dht22'
  | 'ldr'
  | 'thermistor'
  | 'ir_array'
  | 'soil_moisture'
  | 'arduino_uno'
  | 'arduino_nano'
  | 'arduino_mega'
  | 'esp32'
  | 'microbit'

export interface PinDef {
  id: string
  label: string
  /** Relative offset from component origin in schematic grid units (1 unit = 20px) */
  x: number
  y: number
  direction?: 'left' | 'right' | 'top' | 'bottom'
  kind?: 'power' | 'gnd' | 'analog' | 'digital' | 'passive' | 'signal'
}

export interface PropertySpec {
  key: string
  label: string
  type: 'number' | 'select' | 'boolean' | 'color' | 'range'
  unit?: string
  min?: number
  max?: number
  step?: number
  options?: { value: string; label: string }[]
}

export interface ComponentDef {
  kind: ComponentKind
  name: string
  shortName: string
  category: ComponentCategory
  prefix: string
  description: string
  footprint: string
  width: number
  height: number
  pins: PinDef[]
  defaultProps: Record<string, number | string | boolean>
  propertySpecs: PropertySpec[]
  phase?: 'live' | 'behavioral'
}

export interface PlacedComponent {
  id: string
  kind: ComponentKind
  label: string
  /** Position in schematic grid units (1 unit = 20px) */
  x: number
  y: number
  /** Rotation in degrees (0, 90, 180, 270) */
  rotation: 0 | 90 | 180 | 270
  flipped?: boolean
  props: Record<string, number | string | boolean>
}

export interface WireEndpoint {
  componentId: string
  pinId: string
}

export interface Wire {
  id: string
  from: WireEndpoint
  to: WireEndpoint
  color?: string
  /** Optional manual midpoint offset for routing aesthetics */
  midX?: number
}

export interface Netlist {
  /** Maps `"componentId:pinId"` -> integer node index (0 = GND) */
  pinToNode: Record<string, number>
  /** Human-readable net name per node index */
  nodeNames: Record<number, string>
  /** Total number of distinct nodes including 0 (if present) */
  nodeCount: number
  hasGround: boolean
  /** Map node index -> connected pin keys */
  nodeToPins: Record<number, string[]>
  /** Nodes with only one pin connected */
  floatingNodes: number[]
}

export interface ComponentTelemetry {
  currentMa: number
  powerMw: number
  voltageDrop: number
  overloaded?: boolean
  reversed?: boolean
  /** Normalized brightness 0..1 for LEDs/lamps */
  brightness?: number
  /** Pin voltages keyed by pinId */
  pinVoltages: Record<string, number>
}

export interface SimulationResult {
  timeSec: number
  nodeVoltages: Record<number, number>
  componentTelemetry: Record<string, ComponentTelemetry>
  converged: boolean
  iterations: number
  singularMatrix: boolean
  errorMessage?: string
}

export interface DiagnosticMessage {
  id: string
  severity: 'info' | 'warning' | 'error'
  code: string
  title: string
  detail: string
  nodeId?: number
  componentId?: string
  fixLabel?: string
  fixAction?: 'add_gnd' | 'add_led_resistor' | 'open_inspector' | 'reset_sim'
  timestamp: number
}

export interface ScopeSample {
  t: number
  ch1: number
  ch2: number
}

export interface SerialEntry {
  id: number
  timeSec: number
  direction: 'tx' | 'rx' | 'sys'
  text: string
}

export interface McuPinState {
  mode: 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP'
  value: number // 0..1 (digital 0/1 or PWM duty cycle)
  voltage: number
}

export interface MqttMessage {
  topic: string
  payload: string
  qos: 0 | 1 | 2
  retained: boolean
  timestamp: number
}

export interface RobotPose {
  x: number
  y: number
  theta: number
  leftPwm: number
  rightPwm: number
}

export interface DhJoint {
  name: string
  a: number
  alpha: number
  d: number
  theta: number
  min: number
  max: number
}

export interface FirmwareConfig {
  language: 'cpp' | 'python'
  code: string
  blinkPeriodMs: number
  pwmDutyPct: number
  echoEnabled: boolean
}

export interface LabTemplate {
  id: string
  name: string
  category: 'Circuits' | 'Embedded' | 'Analog' | 'Filters' | 'Digital' | 'IoT' | 'Robotics'
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced'
  description: string
  courseOutcome?: string
  components: PlacedComponent[]
  wires: Wire[]
  firmware: FirmwareConfig
  scopeCh1Pin?: WireEndpoint
  scopeCh2Pin?: WireEndpoint
  multimeterPos?: WireEndpoint
  multimeterNeg?: WireEndpoint
  recommendedTimebaseMs?: number
}

export interface ProjectDoc {
  version: string
  name: string
  updatedAt: string
  components: PlacedComponent[]
  wires: Wire[]
  firmware: FirmwareConfig
  scopeCh1Pin: WireEndpoint | null
  scopeCh2Pin: WireEndpoint | null
  multimeterPos: WireEndpoint | null
  multimeterNeg: WireEndpoint | null
}
