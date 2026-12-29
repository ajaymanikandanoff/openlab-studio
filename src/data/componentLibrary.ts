import type { ComponentCategory, ComponentDef, ComponentKind, ComponentSimModel } from '../types'
import { EXTRA_COMPONENTS } from './extraComponents'
import { PART_CATALOG_500 } from './partCatalog500'
import { KLS_PARITY_PARTS } from './klsParityParts'

export const CATEGORY_LABELS: Record<ComponentCategory, string> = {
  sources: 'Sources & Ground',
  passives: 'Passives',
  semiconductors: 'Semiconductors',
  logic: 'Digital Logic',
  electromechanical: 'Electromechanical',
  sensors: 'Sensors',
  mcus: 'Microcontrollers',
}

export const CATEGORY_ORDER: ComponentCategory[] = [
  'sources',
  'passives',
  'semiconductors',
  'mcus',
  'sensors',
  'electromechanical',
  'logic',
]

export const COMPONENT_LIBRARY: ComponentDef[] = [
  // ===================== SOURCES & GROUND =====================
  {
    kind: 'gnd',
    name: 'Ground (Node 0)',
    shortName: 'GND',
    category: 'sources',
    prefix: 'GND',
    description: 'Reference 0V node required by the MNA matrix solver.',
    footprint: 'NET',
    width: 2,
    height: 2,
    pins: [{ id: 'gnd', label: 'GND', x: 0, y: -1, direction: 'top', kind: 'gnd' }],
    defaultProps: {},
    propertySpecs: [],
    phase: 'live',
  },
  {
    kind: 'dc_source',
    name: 'DC Voltage Source',
    shortName: 'V_DC',
    category: 'sources',
    prefix: 'V',
    description: 'Ideal regulated DC voltage source.',
    footprint: 'HDR-2',
    width: 2,
    height: 4,
    pins: [
      { id: 'pos', label: '+', x: 0, y: -2, direction: 'top', kind: 'power' },
      { id: 'neg', label: '-', x: 0, y: 2, direction: 'bottom', kind: 'gnd' },
    ],
    defaultProps: { voltage: 5, maxCurrent: 1 },
    propertySpecs: [
      { key: 'voltage', label: 'Voltage', type: 'number', unit: 'V', min: 0, max: 50, step: 0.5 },
      { key: 'maxCurrent', label: 'Current Limit', type: 'number', unit: 'A', min: 0.01, max: 10, step: 0.1 },
    ],
    phase: 'live',
  },
  {
    kind: 'ac_source',
    name: 'AC Signal Generator',
    shortName: 'V_AC',
    category: 'sources',
    prefix: 'VAC',
    description: 'Arbitrary function generator (sine, square, triangle).',
    footprint: 'BNC-2',
    width: 2,
    height: 4,
    pins: [
      { id: 'pos', label: '+', x: 0, y: -2, direction: 'top', kind: 'signal' },
      { id: 'neg', label: '-', x: 0, y: 2, direction: 'bottom', kind: 'gnd' },
    ],
    defaultProps: { waveform: 'sine', amplitude: 5, frequency: 100, offset: 0 },
    propertySpecs: [
      {
        key: 'waveform',
        label: 'Waveform',
        type: 'select',
        options: [
          { value: 'sine', label: 'Sine' },
          { value: 'square', label: 'Square' },
          { value: 'triangle', label: 'Triangle' },
        ],
      },
      { key: 'amplitude', label: 'Amplitude (pk)', type: 'number', unit: 'V', min: 0.1, max: 30, step: 0.5 },
      { key: 'frequency', label: 'Frequency', type: 'number', unit: 'Hz', min: 0.5, max: 50000, step: 10 },
      { key: 'offset', label: 'DC Offset', type: 'number', unit: 'V', min: -20, max: 20, step: 0.5 },
    ],
    phase: 'live',
  },
  {
    kind: 'battery',
    name: '9V Battery',
    shortName: 'BAT',
    category: 'sources',
    prefix: 'BT',
    description: 'Standard 9V alkaline battery cell.',
    footprint: 'BAT-9V',
    width: 2,
    height: 4,
    pins: [
      { id: 'pos', label: '+', x: 0, y: -2, direction: 'top', kind: 'power' },
      { id: 'neg', label: '-', x: 0, y: 2, direction: 'bottom', kind: 'gnd' },
    ],
    defaultProps: { voltage: 9, internalR: 1.5 },
    propertySpecs: [
      { key: 'voltage', label: 'Voltage', type: 'number', unit: 'V', min: 1.2, max: 24, step: 0.1 },
      { key: 'internalR', label: 'Internal R', type: 'number', unit: 'Ω', min: 0.1, max: 20, step: 0.1 },
    ],
    phase: 'live',
  },
  {
    kind: 'lab_supply',
    name: 'DC Lab Supply (0–30V)',
    shortName: 'PSU',
    category: 'sources',
    prefix: 'PSU',
    description: 'Adjustable bench power supply with constant-voltage output.',
    footprint: 'BENCH-2',
    width: 3,
    height: 4,
    pins: [
      { id: 'pos', label: 'V+', x: 0, y: -2, direction: 'top', kind: 'power' },
      { id: 'neg', label: 'COM', x: 0, y: 2, direction: 'bottom', kind: 'gnd' },
    ],
    defaultProps: { voltage: 12, currentLimit: 2 },
    propertySpecs: [
      { key: 'voltage', label: 'Set Voltage', type: 'range', unit: 'V', min: 0, max: 30, step: 0.5 },
      { key: 'currentLimit', label: 'Current Limit', type: 'number', unit: 'A', min: 0.05, max: 5, step: 0.05 },
    ],
    phase: 'live',
  },

  // ===================== PASSIVES =====================
  {
    kind: 'resistor',
    name: 'Resistor',
    shortName: 'R',
    category: 'passives',
    prefix: 'R',
    description: 'Axial carbon-film resistor with color bands and power rating.',
    footprint: 'R_Axial_DIN0207',
    width: 4,
    height: 2,
    pins: [
      { id: 'a', label: '1', x: -2, y: 0, direction: 'left', kind: 'passive' },
      { id: 'b', label: '2', x: 2, y: 0, direction: 'right', kind: 'passive' },
    ],
    defaultProps: { resistance: 220, tolerance: 5, wattage: 0.25 },
    propertySpecs: [
      { key: 'resistance', label: 'Resistance', type: 'number', unit: 'Ω', min: 0.1, max: 10000000, step: 10 },
      {
        key: 'tolerance',
        label: 'Tolerance',
        type: 'select',
        options: [
          { value: '1', label: '±1%' },
          { value: '5', label: '±5%' },
          { value: '10', label: '±10%' },
        ],
      },
      {
        key: 'wattage',
        label: 'Power Rating',
        type: 'select',
        options: [
          { value: '0.25', label: '1/4 W' },
          { value: '0.5', label: '1/2 W' },
          { value: '1', label: '1 W' },
          { value: '5', label: '5 W' },
        ],
      },
    ],
    phase: 'live',
  },
  {
    kind: 'capacitor',
    name: 'Capacitor',
    shortName: 'C',
    category: 'passives',
    prefix: 'C',
    description: 'Ideal capacitor solved with Backward-Euler companion model.',
    footprint: 'C_Disc_D5',
    width: 4,
    height: 2,
    pins: [
      { id: 'a', label: '1', x: -2, y: 0, direction: 'left', kind: 'passive' },
      { id: 'b', label: '2', x: 2, y: 0, direction: 'right', kind: 'passive' },
    ],
    defaultProps: { capacitanceUf: 1, voltageRating: 25 },
    propertySpecs: [
      { key: 'capacitanceUf', label: 'Capacitance', type: 'number', unit: 'µF', min: 0.001, max: 10000, step: 0.1 },
      { key: 'voltageRating', label: 'Max Voltage', type: 'number', unit: 'V', min: 5, max: 250, step: 5 },
    ],
    phase: 'live',
  },
  {
    kind: 'inductor',
    name: 'Inductor',
    shortName: 'L',
    category: 'passives',
    prefix: 'L',
    description: 'Axial inductor for filters and RLC resonance labs.',
    footprint: 'L_Axial_L9',
    width: 4,
    height: 2,
    pins: [
      { id: 'a', label: '1', x: -2, y: 0, direction: 'left', kind: 'passive' },
      { id: 'b', label: '2', x: 2, y: 0, direction: 'right', kind: 'passive' },
    ],
    defaultProps: { inductanceMh: 10 },
    propertySpecs: [
      { key: 'inductanceMh', label: 'Inductance', type: 'number', unit: 'mH', min: 0.01, max: 10000, step: 1 },
    ],
    phase: 'live',
  },
  {
    kind: 'potentiometer',
    name: 'Potentiometer (10kΩ)',
    shortName: 'POT',
    category: 'passives',
    prefix: 'RV',
    description: '3-terminal variable resistor with interactive wiper knob.',
    footprint: 'POT_Bourns_3362',
    width: 4,
    height: 3,
    pins: [
      { id: 'a', label: '1', x: -2, y: 0, direction: 'left', kind: 'passive' },
      { id: 'b', label: '3', x: 2, y: 0, direction: 'right', kind: 'passive' },
      { id: 'wiper', label: 'W', x: 0, y: -2, direction: 'top', kind: 'signal' },
    ],
    defaultProps: { totalR: 10000, position: 50 },
    propertySpecs: [
      { key: 'totalR', label: 'Total R', type: 'number', unit: 'Ω', min: 100, max: 1000000, step: 1000 },
      { key: 'position', label: 'Wiper Position', type: 'range', unit: '%', min: 0, max: 100, step: 1 },
    ],
    phase: 'live',
  },

  // ===================== SEMICONDUCTORS =====================
  {
    kind: 'diode',
    name: 'Diode (1N4148)',
    shortName: 'D',
    category: 'semiconductors',
    prefix: 'D',
    description: 'Silicon switching diode modeled via Newton-Raphson Shockley equation.',
    footprint: 'D_DO-35',
    width: 4,
    height: 2,
    pins: [
      { id: 'anode', label: 'A', x: -2, y: 0, direction: 'left', kind: 'passive' },
      { id: 'cathode', label: 'K', x: 2, y: 0, direction: 'right', kind: 'passive' },
    ],
    defaultProps: { vf: 0.7 },
    propertySpecs: [
      { key: 'vf', label: 'Forward Drop', type: 'number', unit: 'V', min: 0.2, max: 1.5, step: 0.05 },
    ],
    phase: 'live',
  },
  {
    kind: 'zener',
    name: 'Zener Diode (5.1V)',
    shortName: 'ZD',
    category: 'semiconductors',
    prefix: 'ZD',
    description: 'Voltage-clamping Zener diode.',
    footprint: 'D_DO-35',
    width: 4,
    height: 2,
    pins: [
      { id: 'anode', label: 'A', x: -2, y: 0, direction: 'left', kind: 'passive' },
      { id: 'cathode', label: 'K', x: 2, y: 0, direction: 'right', kind: 'passive' },
    ],
    defaultProps: { vz: 5.1 },
    propertySpecs: [
      { key: 'vz', label: 'Zener V', type: 'number', unit: 'V', min: 1.8, max: 24, step: 0.1 },
    ],
    phase: 'live',
  },
  {
    kind: 'led',
    name: 'LED 5mm',
    shortName: 'LED',
    category: 'semiconductors',
    prefix: 'LED',
    description: '5mm light-emitting diode with live current-driven glow & burnout alert.',
    footprint: 'LED_D5.0mm',
    width: 4,
    height: 2,
    pins: [
      { id: 'anode', label: 'A+', x: -2, y: 0, direction: 'left', kind: 'passive' },
      { id: 'cathode', label: 'K-', x: 2, y: 0, direction: 'right', kind: 'passive' },
    ],
    defaultProps: { color: '#ef4444', maxCurrentMa: 25 },
    propertySpecs: [
      {
        key: 'color',
        label: 'Color',
        type: 'select',
        options: [
          { value: '#ef4444', label: 'Red (1.9V)' },
          { value: '#f59e0b', label: 'Amber (2.0V)' },
          { value: '#10b981', label: 'Green (2.1V)' },
          { value: '#3b82f6', label: 'Blue (3.0V)' },
          { value: '#f8fafc', label: 'White (3.1V)' },
        ],
      },
      { key: 'maxCurrentMa', label: 'Max Current', type: 'number', unit: 'mA', min: 5, max: 100, step: 5 },
    ],
    phase: 'live',
  },
  {
    kind: 'rgb_led',
    name: 'RGB LED (Common Cathode)',
    shortName: 'RGB',
    category: 'semiconductors',
    prefix: 'RGB',
    description: 'Tri-color common-cathode LED.',
    footprint: 'LED_D5.0mm-4',
    width: 4,
    height: 3,
    pins: [
      { id: 'r', label: 'R', x: -2, y: -1, direction: 'left', kind: 'signal' },
      { id: 'g', label: 'G', x: -2, y: 0, direction: 'left', kind: 'signal' },
      { id: 'b', label: 'B', x: -2, y: 1, direction: 'left', kind: 'signal' },
      { id: 'cathode', label: 'COM', x: 2, y: 0, direction: 'right', kind: 'gnd' },
    ],
    defaultProps: {},
    propertySpecs: [],
    phase: 'live',
  },
  {
    kind: 'bjt_npn',
    name: 'NPN BJT (2N2222)',
    shortName: 'Q_NPN',
    category: 'semiconductors',
    prefix: 'Q',
    description: 'General-purpose NPN bipolar junction transistor.',
    footprint: 'TO-92',
    width: 4,
    height: 4,
    pins: [
      { id: 'base', label: 'B', x: -2, y: 0, direction: 'left', kind: 'signal' },
      { id: 'collector', label: 'C', x: 1, y: -2, direction: 'top', kind: 'passive' },
      { id: 'emitter', label: 'E', x: 1, y: 2, direction: 'bottom', kind: 'passive' },
    ],
    defaultProps: { beta: 100 },
    propertySpecs: [
      { key: 'beta', label: 'Gain (β / hFE)', type: 'number', min: 10, max: 500, step: 10 },
    ],
    phase: 'live',
  },
  {
    kind: 'mosfet_n',
    name: 'N-Channel MOSFET',
    shortName: 'M_N',
    category: 'semiconductors',
    prefix: 'M',
    description: 'Logic-level N-channel enhancement MOSFET.',
    footprint: 'TO-220',
    width: 4,
    height: 4,
    pins: [
      { id: 'gate', label: 'G', x: -2, y: 0, direction: 'left', kind: 'signal' },
      { id: 'drain', label: 'D', x: 1, y: -2, direction: 'top', kind: 'passive' },
      { id: 'source', label: 'S', x: 1, y: 2, direction: 'bottom', kind: 'passive' },
    ],
    defaultProps: { vth: 2.0, rdsOn: 0.05 },
    propertySpecs: [
      { key: 'vth', label: 'Threshold Vgs(th)', type: 'number', unit: 'V', min: 0.5, max: 6, step: 0.1 },
      { key: 'rdsOn', label: 'Rds(on)', type: 'number', unit: 'Ω', min: 0.005, max: 10, step: 0.05 },
    ],
    phase: 'live',
  },
  {
    kind: 'opamp',
    name: 'LM741 Op-Amp',
    shortName: 'OPAMP',
    category: 'semiconductors',
    prefix: 'U',
    description: 'General-purpose operational amplifier with clamped rail output.',
    footprint: 'DIP-8',
    width: 4,
    height: 4,
    pins: [
      { id: 'in_pos', label: '+', x: -2, y: -1, direction: 'left', kind: 'signal' },
      { id: 'in_neg', label: '-', x: -2, y: 1, direction: 'left', kind: 'signal' },
      { id: 'out', label: 'OUT', x: 2, y: 0, direction: 'right', kind: 'signal' },
    ],
    defaultProps: { gain: 100000, vSat: 13.5 },
    propertySpecs: [
      { key: 'gain', label: 'Open-Loop Gain', type: 'number', min: 100, max: 1000000, step: 1000 },
      { key: 'vSat', label: 'Output Swing ±V', type: 'number', unit: 'V', min: 3, max: 24, step: 0.5 },
    ],
    phase: 'live',
  },

  // ===================== MICROCONTROLLERS =====================
  {
    kind: 'arduino_uno',
    name: 'Arduino Uno R3',
    shortName: 'UNO',
    category: 'mcus',
    prefix: 'MCU',
    description: 'ATmega328P microcontroller board (14 digital I/O, 6 analog, 5V logic).',
    footprint: 'ARDUINO_UNO',
    width: 8,
    height: 9,
    pins: [
      { id: '5V', label: '5V', x: -4, y: -3, direction: 'left', kind: 'power' },
      { id: '3V3', label: '3.3V', x: -4, y: -2, direction: 'left', kind: 'power' },
      { id: 'GND', label: 'GND', x: -4, y: -1, direction: 'left', kind: 'gnd' },
      { id: 'A0', label: 'A0', x: -4, y: 1, direction: 'left', kind: 'analog' },
      { id: 'A1', label: 'A1', x: -4, y: 2, direction: 'left', kind: 'analog' },
      { id: 'A2', label: 'A2', x: -4, y: 3, direction: 'left', kind: 'analog' },
      { id: 'D13', label: 'D13', x: 4, y: -3, direction: 'right', kind: 'digital' },
      { id: 'D12', label: 'D12', x: 4, y: -2, direction: 'right', kind: 'digital' },
      { id: 'D11', label: 'D11~', x: 4, y: -1, direction: 'right', kind: 'digital' },
      { id: 'D10', label: 'D10~', x: 4, y: 0, direction: 'right', kind: 'digital' },
      { id: 'D9', label: 'D9~', x: 4, y: 1, direction: 'right', kind: 'digital' },
      { id: 'D8', label: 'D8', x: 4, y: 2, direction: 'right', kind: 'digital' },
      { id: 'D7', label: 'D7', x: 4, y: 3, direction: 'right', kind: 'digital' },
    ],
    defaultProps: { clockMhz: 16, vcc: 5 },
    propertySpecs: [
      { key: 'vcc', label: 'Logic Voltage', type: 'number', unit: 'V', min: 3.3, max: 5, step: 0.1 },
    ],
    phase: 'live',
  },
  {
    kind: 'arduino_nano',
    name: 'Arduino Nano',
    shortName: 'NANO',
    category: 'mcus',
    prefix: 'MCU',
    description: 'Compact breadboard-friendly ATmega328P MCU.',
    footprint: 'DIP-30',
    width: 6,
    height: 7,
    pins: [
      { id: '5V', label: '5V', x: -3, y: -2, direction: 'left', kind: 'power' },
      { id: 'GND', label: 'GND', x: -3, y: -1, direction: 'left', kind: 'gnd' },
      { id: 'A0', label: 'A0', x: -3, y: 1, direction: 'left', kind: 'analog' },
      { id: 'D13', label: 'D13', x: 3, y: -2, direction: 'right', kind: 'digital' },
      { id: 'D11', label: 'D11~', x: 3, y: -1, direction: 'right', kind: 'digital' },
      { id: 'D9', label: 'D9~', x: 3, y: 1, direction: 'right', kind: 'digital' },
    ],
    defaultProps: { vcc: 5 },
    propertySpecs: [],
    phase: 'behavioral',
  },
  {
    kind: 'arduino_mega',
    name: 'Arduino Mega 2560',
    shortName: 'MEGA',
    category: 'mcus',
    prefix: 'MCU',
    description: 'High-I/O ATmega2560 microcontroller board.',
    footprint: 'ARDUINO_MEGA',
    width: 8,
    height: 9,
    pins: [
      { id: '5V', label: '5V', x: -4, y: -3, direction: 'left', kind: 'power' },
      { id: 'GND', label: 'GND', x: -4, y: -1, direction: 'left', kind: 'gnd' },
      { id: 'A0', label: 'A0', x: -4, y: 1, direction: 'left', kind: 'analog' },
      { id: 'D13', label: 'D13', x: 4, y: -3, direction: 'right', kind: 'digital' },
      { id: 'D12', label: 'D12', x: 4, y: -2, direction: 'right', kind: 'digital' },
      { id: 'D11', label: 'D11~', x: 4, y: -1, direction: 'right', kind: 'digital' },
      { id: 'D9', label: 'D9~', x: 4, y: 1, direction: 'right', kind: 'digital' },
    ],
    defaultProps: { vcc: 5 },
    propertySpecs: [],
    phase: 'behavioral',
  },
  {
    kind: 'esp32',
    name: 'ESP32 DevKit V1',
    shortName: 'ESP32',
    category: 'mcus',
    prefix: 'MCU',
    description: 'Wi-Fi / BLE 3.3V dual-core MCU with MQTT telemetry stub support.',
    footprint: 'ESP32_DEVKIT',
    width: 7,
    height: 8,
    pins: [
      { id: '3V3', label: '3V3', x: -3.5, y: -2.5, direction: 'left', kind: 'power' },
      { id: 'GND', label: 'GND', x: -3.5, y: -1.5, direction: 'left', kind: 'gnd' },
      { id: 'GPIO34', label: 'IO34', x: -3.5, y: 0.5, direction: 'left', kind: 'analog' },
      { id: 'GPIO35', label: 'IO35', x: -3.5, y: 1.5, direction: 'left', kind: 'analog' },
      { id: 'GPIO2', label: 'IO2', x: 3.5, y: -2.5, direction: 'right', kind: 'digital' },
      { id: 'GPIO4', label: 'IO4', x: 3.5, y: -1.5, direction: 'right', kind: 'digital' },
      { id: 'GPIO5', label: 'IO5', x: 3.5, y: -0.5, direction: 'right', kind: 'digital' },
      { id: 'GPIO18', label: 'IO18', x: 3.5, y: 1.5, direction: 'right', kind: 'digital' },
    ],
    defaultProps: { vcc: 3.3 },
    propertySpecs: [],
    phase: 'behavioral',
  },
  {
    kind: 'microbit',
    name: 'BBC micro:bit',
    shortName: 'uBIT',
    category: 'mcus',
    prefix: 'MCU',
    description: 'Educational ARM Cortex-M4 board with LED matrix.',
    footprint: 'MICROBIT',
    width: 6,
    height: 6,
    pins: [
      { id: '3V', label: '3V', x: -3, y: -1, direction: 'left', kind: 'power' },
      { id: 'GND', label: 'GND', x: -3, y: 1, direction: 'left', kind: 'gnd' },
      { id: 'P0', label: 'P0', x: 3, y: -1, direction: 'right', kind: 'digital' },
      { id: 'P1', label: 'P1', x: 3, y: 1, direction: 'right', kind: 'digital' },
    ],
    defaultProps: { vcc: 3.3 },
    propertySpecs: [],
    phase: 'behavioral',
  },

  // ===================== SENSORS =====================
  {
    kind: 'hcsr04',
    name: 'HC-SR04 Ultrasonic',
    shortName: 'SR04',
    category: 'sensors',
    prefix: 'S',
    description: 'Ultrasonic distance ranger (2–400 cm) with interactive target slider.',
    footprint: 'HCSR04',
    width: 6,
    height: 4,
    pins: [
      { id: 'VCC', label: 'VCC', x: -2, y: 2, direction: 'bottom', kind: 'power' },
      { id: 'TRIG', label: 'TRIG', x: -1, y: 2, direction: 'bottom', kind: 'signal' },
      { id: 'ECHO', label: 'ECHO', x: 1, y: 2, direction: 'bottom', kind: 'signal' },
      { id: 'GND', label: 'GND', x: 2, y: 2, direction: 'bottom', kind: 'gnd' },
    ],
    defaultProps: { distanceCm: 42 },
    propertySpecs: [
      { key: 'distanceCm', label: 'Target Distance', type: 'range', unit: 'cm', min: 2, max: 400, step: 1 },
    ],
    phase: 'live',
  },
  {
    kind: 'dht22',
    name: 'DHT22 Temp/Humidity',
    shortName: 'DHT22',
    category: 'sensors',
    prefix: 'S',
    description: 'Digital temperature & humidity sensor.',
    footprint: 'DHT22',
    width: 5,
    height: 4,
    pins: [
      { id: 'VCC', label: 'VCC', x: -1, y: 2, direction: 'bottom', kind: 'power' },
      { id: 'DATA', label: 'DATA', x: 0, y: 2, direction: 'bottom', kind: 'signal' },
      { id: 'GND', label: 'GND', x: 1, y: 2, direction: 'bottom', kind: 'gnd' },
    ],
    defaultProps: { temperatureC: 26.4, humidityPct: 58 },
    propertySpecs: [
      { key: 'temperatureC', label: 'Temperature', type: 'range', unit: '°C', min: -10, max: 80, step: 0.5 },
      { key: 'humidityPct', label: 'Humidity', type: 'range', unit: '%', min: 5, max: 99, step: 1 },
    ],
    phase: 'behavioral',
  },
  {
    kind: 'ldr',
    name: 'LDR Photoresistor',
    shortName: 'LDR',
    category: 'sensors',
    prefix: 'LDR',
    description: 'Light-dependent resistor (dark ~100kΩ, bright ~400Ω).',
    footprint: 'LDR_5mm',
    width: 4,
    height: 2,
    pins: [
      { id: 'a', label: '1', x: -2, y: 0, direction: 'left', kind: 'passive' },
      { id: 'b', label: '2', x: 2, y: 0, direction: 'right', kind: 'passive' },
    ],
    defaultProps: { lightPct: 60 },
    propertySpecs: [
      { key: 'lightPct', label: 'Ambient Light', type: 'range', unit: '%', min: 0, max: 100, step: 1 },
    ],
    phase: 'live',
  },
  {
    kind: 'thermistor',
    name: 'NTC Thermistor',
    shortName: 'NTC',
    category: 'sensors',
    prefix: 'TH',
    description: 'Negative temperature coefficient resistor (10kΩ @ 25°C).',
    footprint: 'NTC_5mm',
    width: 4,
    height: 2,
    pins: [
      { id: 'a', label: '1', x: -2, y: 0, direction: 'left', kind: 'passive' },
      { id: 'b', label: '2', x: 2, y: 0, direction: 'right', kind: 'passive' },
    ],
    defaultProps: { tempC: 25 },
    propertySpecs: [
      { key: 'tempC', label: 'Temperature', type: 'range', unit: '°C', min: 0, max: 100, step: 1 },
    ],
    phase: 'live',
  },
  {
    kind: 'ir_array',
    name: '5-Ch IR Line Sensor',
    shortName: 'IR5',
    category: 'sensors',
    prefix: 'IR',
    description: '5-channel infrared reflectance bar for line-follower robotics.',
    footprint: 'IR_ARRAY_5',
    width: 6,
    height: 3,
    pins: [
      { id: 'VCC', label: 'VCC', x: -2, y: 1.5, direction: 'bottom', kind: 'power' },
      { id: 'OUT', label: 'OUT', x: 0, y: 1.5, direction: 'bottom', kind: 'signal' },
      { id: 'GND', label: 'GND', x: 2, y: 1.5, direction: 'bottom', kind: 'gnd' },
    ],
    defaultProps: { lineOffset: 0 },
    propertySpecs: [
      { key: 'lineOffset', label: 'Line Position', type: 'range', min: -2, max: 2, step: 0.2 },
    ],
    phase: 'behavioral',
  },
  {
    kind: 'soil_moisture',
    name: 'Soil Moisture Sensor',
    shortName: 'SOIL',
    category: 'sensors',
    prefix: 'SM',
    description: 'Analog capacitive soil moisture probe.',
    footprint: 'SOIL_CAP',
    width: 5,
    height: 3,
    pins: [
      { id: 'VCC', label: 'VCC', x: -1, y: 1.5, direction: 'bottom', kind: 'power' },
      { id: 'AO', label: 'AO', x: 0, y: 1.5, direction: 'bottom', kind: 'analog' },
      { id: 'GND', label: 'GND', x: 1, y: 1.5, direction: 'bottom', kind: 'gnd' },
    ],
    defaultProps: { moisturePct: 45 },
    propertySpecs: [
      { key: 'moisturePct', label: 'Moisture', type: 'range', unit: '%', min: 0, max: 100, step: 1 },
    ],
    phase: 'behavioral',
  },

  // ===================== ELECTROMECHANICAL =====================
  {
    kind: 'pushbutton',
    name: 'Pushbutton (Momentary)',
    shortName: 'BTN',
    category: 'electromechanical',
    prefix: 'SW',
    description: 'Normally-open tactile pushbutton switch.',
    footprint: 'SW_PUSH_6mm',
    width: 4,
    height: 2,
    pins: [
      { id: 'a', label: '1', x: -2, y: 0, direction: 'left', kind: 'passive' },
      { id: 'b', label: '2', x: 2, y: 0, direction: 'right', kind: 'passive' },
    ],
    defaultProps: { closed: false },
    propertySpecs: [{ key: 'closed', label: 'Pressed / Closed', type: 'boolean' }],
    phase: 'live',
  },
  {
    kind: 'switch',
    name: 'Slide Switch (SPST)',
    shortName: 'SW',
    category: 'electromechanical',
    prefix: 'SW',
    description: 'Toggle SPST switch.',
    footprint: 'SW_SPST',
    width: 4,
    height: 2,
    pins: [
      { id: 'a', label: '1', x: -2, y: 0, direction: 'left', kind: 'passive' },
      { id: 'b', label: '2', x: 2, y: 0, direction: 'right', kind: 'passive' },
    ],
    defaultProps: { closed: true },
    propertySpecs: [{ key: 'closed', label: 'Closed (ON)', type: 'boolean' }],
    phase: 'live',
  },
  {
    kind: 'relay',
    name: 'SPDT Relay (5V)',
    shortName: 'RLY',
    category: 'electromechanical',
    prefix: 'K',
    description: 'Electromechanical relay module.',
    footprint: 'RELAY_SPDT',
    width: 5,
    height: 4,
    pins: [
      { id: 'coil_a', label: 'C+', x: -2.5, y: -1, direction: 'left', kind: 'signal' },
      { id: 'coil_b', label: 'C-', x: -2.5, y: 1, direction: 'left', kind: 'gnd' },
      { id: 'com', label: 'COM', x: 2.5, y: -1, direction: 'right', kind: 'passive' },
      { id: 'no', label: 'NO', x: 2.5, y: 1, direction: 'right', kind: 'passive' },
    ],
    defaultProps: { coilR: 70 },
    propertySpecs: [{ key: 'coilR', label: 'Coil Resistance', type: 'number', unit: 'Ω', min: 20, max: 1000, step: 10 }],
    phase: 'behavioral',
  },
  {
    kind: 'dc_motor',
    name: 'DC Motor',
    shortName: 'M',
    category: 'electromechanical',
    prefix: 'M',
    description: 'Brushed DC motor modeled as winding resistance.',
    footprint: 'MOTOR_DC',
    width: 4,
    height: 3,
    pins: [
      { id: 'a', label: '+', x: -2, y: 0, direction: 'left', kind: 'passive' },
      { id: 'b', label: '-', x: 2, y: 0, direction: 'right', kind: 'passive' },
    ],
    defaultProps: { windingR: 12 },
    propertySpecs: [{ key: 'windingR', label: 'Winding R', type: 'number', unit: 'Ω', min: 1, max: 200, step: 1 }],
    phase: 'live',
  },
  {
    kind: 'servo',
    name: 'Micro Servo (SG90)',
    shortName: 'SRV',
    category: 'electromechanical',
    prefix: 'SRV',
    description: '180° positional micro servo motor.',
    footprint: 'SG90',
    width: 4,
    height: 3,
    pins: [
      { id: 'sig', label: 'SIG', x: -2, y: -1, direction: 'left', kind: 'signal' },
      { id: 'vcc', label: '5V', x: -2, y: 0, direction: 'left', kind: 'power' },
      { id: 'gnd', label: 'GND', x: -2, y: 1, direction: 'left', kind: 'gnd' },
    ],
    defaultProps: { angleDeg: 90 },
    propertySpecs: [{ key: 'angleDeg', label: 'Target Angle', type: 'range', unit: '°', min: 0, max: 180, step: 1 }],
    phase: 'behavioral',
  },
  {
    kind: 'buzzer',
    name: 'Piezo Buzzer',
    shortName: 'BZ',
    category: 'electromechanical',
    prefix: 'BZ',
    description: 'Active piezo buzzer indicator.',
    footprint: 'BUZZER_12mm',
    width: 4,
    height: 2,
    pins: [
      { id: 'a', label: '+', x: -2, y: 0, direction: 'left', kind: 'passive' },
      { id: 'b', label: '-', x: 2, y: 0, direction: 'right', kind: 'passive' },
    ],
    defaultProps: { resistance: 120 },
    propertySpecs: [],
    phase: 'live',
  },

  // ===================== DIGITAL LOGIC =====================
  {
    kind: 'gate_and',
    name: 'AND Gate',
    shortName: 'AND',
    category: 'logic',
    prefix: 'U',
    description: '2-input CMOS AND logic gate (5V logic).',
    footprint: 'SOIC-14',
    width: 4,
    height: 3,
    pins: [
      { id: 'a', label: 'A', x: -2, y: -1, direction: 'left', kind: 'digital' },
      { id: 'b', label: 'B', x: -2, y: 1, direction: 'left', kind: 'digital' },
      { id: 'y', label: 'Y', x: 2, y: 0, direction: 'right', kind: 'digital' },
    ],
    defaultProps: {},
    propertySpecs: [],
    phase: 'live',
  },
  {
    kind: 'gate_or',
    name: 'OR Gate',
    shortName: 'OR',
    category: 'logic',
    prefix: 'U',
    description: '2-input CMOS OR logic gate.',
    footprint: 'SOIC-14',
    width: 4,
    height: 3,
    pins: [
      { id: 'a', label: 'A', x: -2, y: -1, direction: 'left', kind: 'digital' },
      { id: 'b', label: 'B', x: -2, y: 1, direction: 'left', kind: 'digital' },
      { id: 'y', label: 'Y', x: 2, y: 0, direction: 'right', kind: 'digital' },
    ],
    defaultProps: {},
    propertySpecs: [],
    phase: 'live',
  },
  {
    kind: 'gate_not',
    name: 'NOT Inverter',
    shortName: 'NOT',
    category: 'logic',
    prefix: 'U',
    description: 'Single-input CMOS logic inverter.',
    footprint: 'SOIC-14',
    width: 4,
    height: 2,
    pins: [
      { id: 'a', label: 'A', x: -2, y: 0, direction: 'left', kind: 'digital' },
      { id: 'y', label: 'Y', x: 2, y: 0, direction: 'right', kind: 'digital' },
    ],
    defaultProps: {},
    propertySpecs: [],
    phase: 'live',
  },
  {
    kind: 'gate_nand',
    name: 'NAND Gate',
    shortName: 'NAND',
    category: 'logic',
    prefix: 'U',
    description: '2-input universal NAND gate.',
    footprint: 'SOIC-14',
    width: 4,
    height: 3,
    pins: [
      { id: 'a', label: 'A', x: -2, y: -1, direction: 'left', kind: 'digital' },
      { id: 'b', label: 'B', x: -2, y: 1, direction: 'left', kind: 'digital' },
      { id: 'y', label: 'Y', x: 2, y: 0, direction: 'right', kind: 'digital' },
    ],
    defaultProps: {},
    propertySpecs: [],
    phase: 'live',
  },
  {
    kind: 'gate_xor',
    name: 'XOR Gate',
    shortName: 'XOR',
    category: 'logic',
    prefix: 'U',
    description: '2-input exclusive-OR gate.',
    footprint: 'SOIC-14',
    width: 4,
    height: 3,
    pins: [
      { id: 'a', label: 'A', x: -2, y: -1, direction: 'left', kind: 'digital' },
      { id: 'b', label: 'B', x: -2, y: 1, direction: 'left', kind: 'digital' },
      { id: 'y', label: 'Y', x: 2, y: 0, direction: 'right', kind: 'digital' },
    ],
    defaultProps: {},
    propertySpecs: [],
    phase: 'live',
  },
  {
    kind: 'dff',
    name: 'D Flip-Flop',
    shortName: 'DFF',
    category: 'logic',
    prefix: 'U',
    description: 'Positive-edge triggered D flip-flop (Phase 3 full clock sync).',
    footprint: 'SOIC-14',
    width: 4,
    height: 4,
    pins: [
      { id: 'd', label: 'D', x: -2, y: -1, direction: 'left', kind: 'digital' },
      { id: 'clk', label: 'CLK', x: -2, y: 1, direction: 'left', kind: 'digital' },
      { id: 'q', label: 'Q', x: 2, y: -1, direction: 'right', kind: 'digital' },
      { id: 'qn', label: 'Q̅', x: 2, y: 1, direction: 'right', kind: 'digital' },
    ],
    defaultProps: {},
    propertySpecs: [],
    phase: 'behavioral',
  },
  {
    kind: 'counter_4bit',
    name: '4-Bit Sync Counter',
    shortName: 'CTR4',
    category: 'logic',
    prefix: 'U',
    description: '4-bit synchronous up/down binary counter.',
    footprint: 'DIP-16',
    width: 5,
    height: 5,
    pins: [
      { id: 'clk', label: 'CLK', x: -2.5, y: -1, direction: 'left', kind: 'digital' },
      { id: 'rst', label: 'RST', x: -2.5, y: 1, direction: 'left', kind: 'digital' },
      { id: 'q0', label: 'Q0', x: 2.5, y: -1.5, direction: 'right', kind: 'digital' },
      { id: 'q1', label: 'Q1', x: 2.5, y: -0.5, direction: 'right', kind: 'digital' },
      { id: 'q2', label: 'Q2', x: 2.5, y: 0.5, direction: 'right', kind: 'digital' },
      { id: 'q3', label: 'Q3', x: 2.5, y: 1.5, direction: 'right', kind: 'digital' },
    ],
    defaultProps: {},
    propertySpecs: [],
    phase: 'behavioral',
  },
  {
    kind: 'seven_seg',
    name: '7-Segment Display',
    shortName: '7SEG',
    category: 'logic',
    prefix: 'DSP',
    description: 'Common-cathode numeric 7-segment LED display.',
    footprint: '7SEG-5611AS',
    width: 4,
    height: 5,
    pins: [
      { id: 'in', label: 'IN', x: -2, y: 0, direction: 'left', kind: 'digital' },
      { id: 'gnd', label: 'COM', x: 0, y: 2.5, direction: 'bottom', kind: 'gnd' },
    ],
    defaultProps: { digit: 0 },
    propertySpecs: [{ key: 'digit', label: 'Manual Digit', type: 'range', min: 0, max: 9, step: 1 }],
    phase: 'behavioral',
  },
]

COMPONENT_LIBRARY.push(...EXTRA_COMPONENTS, ...PART_CATALOG_500, ...KLS_PARITY_PARTS)

function inferSimModel(def: ComponentDef): ComponentSimModel {
  if (def.simModel) return def.simModel
  const k = def.kind
  if (k === 'gnd') return { type: 'gnd' }
  if (k === 'resistor' || k === 'buzzer' || k === 'speaker' || k === 'solenoid' || k === 'fuse') {
    return { type: 'resistor', ohms: Number(def.defaultProps.resistance ?? 100), propKey: 'resistance' }
  }
  if (k === 'dc_motor') return { type: 'resistor', ohms: Number(def.defaultProps.windingR ?? 12), propKey: 'windingR' }
  if (k === 'capacitor' || k === 'cap_electrolytic') return { type: 'capacitor', propKey: 'capacitanceUf' }
  if (k === 'inductor') return { type: 'inductor', propKey: 'inductanceMh' }
  if (k === 'potentiometer' || k === 'trimpot') return { type: 'potentiometer' }
  if (k === 'vcc_5v') return { type: 'vsource', voltage: 5, rSeries: 0.05 }
  if (k === 'vcc_3v3') return { type: 'vsource', voltage: 3.3, rSeries: 0.05 }
  if (k === 'dc_source' || k === 'lab_supply' || k === 'battery' || k === 'lipo_cell' || k === 'solar_panel') {
    return { type: 'vsource', propKey: 'voltage', rSeries: Number(def.defaultProps.internalR ?? 0) }
  }
  if (k === 'ac_source' || k === 'pulse_source') return { type: 'ac_source' }
  if (k === 'timer_555') return { type: 'pulse', freqHz: 2, duty: 0.5, vHigh: 5 }
  if (k === 'reg_7805') return { type: 'vsource', voltage: 5, rSeries: 0.1 }
  if (k === 'diode' || k === 'diode_1n4007' || k === 'schottky') {
    return {
      type: 'diode',
      isVal: k === 'schottky' ? 1e-5 : 2.52e-9,
      nVt: k === 'schottky' ? 0.036 : 1.752 * 0.02585,
    }
  }
  if (k === 'zener') return { type: 'zener', vz: Number(def.defaultProps.vz ?? 5.1) }
  if (k === 'led') return { type: 'led', color: String(def.defaultProps.color ?? '#ef4444') }
  if (k === 'rgb_led') return { type: 'rgb_led' }
  if (k === 'bjt_npn') return { type: 'bjt_npn', beta: Number(def.defaultProps.beta ?? 100) }
  if (k === 'bjt_pnp') return { type: 'bjt_pnp', beta: Number(def.defaultProps.beta ?? 100) }
  if (k === 'mosfet_n' || k === 'igbt') return { type: 'mosfet_n', vth: Number(def.defaultProps.vth ?? 2), rdsOn: Number(def.defaultProps.rdsOn ?? 0.05) }
  if (k === 'mosfet_p') return { type: 'mosfet_p', vth: 2, rdsOn: 0.1 }
  if (k === 'opamp') return { type: 'opamp', gain: Number(def.defaultProps.gain ?? 100000), vSat: Number(def.defaultProps.vSat ?? 13.5) }
  if (k === 'pushbutton' || k === 'switch') return { type: 'switch' }
  if (k === 'relay') return { type: 'relay', coilR: 70, tripV: 3.0 }
  if (k === 'ldr') return { type: 'ldr' }
  if (k === 'thermistor') return { type: 'ntc', r0: 10000, beta: 3950 }
  if (k === 'hcsr04') return { type: 'hcsr04' }
  if (k === 'gate_and') return { type: 'logic_gate', op: 'AND' }
  if (k === 'gate_or') return { type: 'logic_gate', op: 'OR' }
  if (k === 'gate_not') return { type: 'logic_gate', op: 'NOT' }
  if (k === 'gate_nand') return { type: 'logic_gate', op: 'NAND' }
  if (k === 'gate_nor') return { type: 'logic_gate', op: 'NOR' }
  if (k === 'gate_xor') return { type: 'logic_gate', op: 'XOR' }
  if (k === 'gate_xnor') return { type: 'logic_gate', op: 'XNOR' }
  if (k === 'dht11' || k === 'dht22') {
    return { type: 'sensor_analog', propKey: 'temperatureC', minIn: -10, maxIn: 80, minV: 0.2, maxV: 4.5, outPin: 'DATA' }
  }
  if (k === 'pir_sensor') return { type: 'sensor_digital', propKey: 'motion', vHigh: 5, outPin: 'OUT' }
  if (k === 'ir_obstacle') return { type: 'sensor_digital', propKey: 'detected', vHigh: 5, outPin: 'OUT' }
  if (k === 'flame_sensor') return { type: 'sensor_digital', propKey: 'flameDetected', vHigh: 5, outPin: 'DO' }
  if (k === 'hall_sensor') return { type: 'sensor_digital', propKey: 'magnetNear', vHigh: 5, outPin: 'OUT' }
  if (k === 'mq2_gas') return { type: 'sensor_analog', propKey: 'ppm', minIn: 10, maxIn: 1000, minV: 0.3, maxV: 4.8, outPin: 'AO' }
  if (k === 'soil_moisture') return { type: 'sensor_analog', propKey: 'moisturePct', minIn: 0, maxIn: 100, minV: 0.5, maxV: 4.6, invert: true, outPin: 'AO' }
  if (k === 'rain_sensor') return { type: 'sensor_analog', propKey: 'wetnessPct', minIn: 0, maxIn: 100, minV: 0.4, maxV: 4.8, invert: true, outPin: 'AO' }
  if (k === 'sound_sensor') return { type: 'sensor_analog', propKey: 'dbLevel', minIn: 20, maxIn: 110, minV: 0.2, maxV: 4.8, outPin: 'AO' }
  if (k === 'ir_array') return { type: 'sensor_analog', propKey: 'lineOffset', minIn: -2, maxIn: 2, minV: 0.2, maxV: 4.8, outPin: 'OUT' }
  if (k === 'bmp280') return { type: 'sensor_analog', propKey: 'pressureHpa', minIn: 900, maxIn: 1100, minV: 0.5, maxV: 4.5, outPin: 'SDA' }
  if (k === 'mpu6050') return { type: 'sensor_analog', propKey: 'pitchDeg', minIn: -90, maxIn: 90, minV: 0.2, maxV: 3.1, outPin: 'SDA' }
  if (k === 'acs712') return { type: 'vsource', voltage: 2.5, rSeries: 100 }
  if (def.category === 'mcus') return { type: 'mcu', vcc: Number(def.defaultProps.vcc ?? 5) }
  return { type: 'resistor', ohms: 10000 }
}

const COMPONENT_MAP = new Map<ComponentKind, ComponentDef>()
for (const def of COMPONENT_LIBRARY) {
  def.simModel = inferSimModel(def)
  COMPONENT_MAP.set(def.kind, def)
}

export function getComponentDef(kind: ComponentKind): ComponentDef {
  const def = COMPONENT_MAP.get(kind)
  if (!def) {
    throw new Error(`Unknown component kind: ${kind}`)
  }
  return def
}

/**
 * Compute world-space grid coordinates of a component's pin taking rotation into account.
 */
export function getPinWorldPos(
  comp: { x: number; y: number; rotation: 0 | 90 | 180 | 270; kind: ComponentKind },
  pinId: string,
): { x: number; y: number } {
  const def = getComponentDef(comp.kind)
  const pin = def.pins.find((p) => p.id === pinId)
  if (!pin) return { x: comp.x, y: comp.y }
  let rx = pin.x
  let ry = pin.y
  switch (comp.rotation) {
    case 90:
      rx = -pin.y
      ry = pin.x
      break
    case 180:
      rx = -pin.x
      ry = -pin.y
      break
    case 270:
      rx = pin.y
      ry = -pin.x
      break
    default:
      break
  }
  return { x: comp.x + rx, y: comp.y + ry }
}

/** Format engineering value with SI prefix (e.g. 10000 -> 10kΩ) */
export function formatEng(value: number, unit: string, digits = 2): string {
  if (!Number.isFinite(value)) return `— ${unit}`
  const abs = Math.abs(value)
  if (abs === 0) return `0 ${unit}`
  if (abs >= 1e6) return `${(value / 1e6).toFixed(digits).replace(/\.?0+$/, '')}M${unit}`
  if (abs >= 1e3) return `${(value / 1e3).toFixed(digits).replace(/\.?0+$/, '')}k${unit}`
  if (abs >= 1) return `${value.toFixed(digits).replace(/\.?0+$/, '')}${unit}`
  if (abs >= 1e-3) return `${(value * 1e3).toFixed(digits).replace(/\.?0+$/, '')}m${unit}`
  if (abs >= 1e-6) return `${(value * 1e6).toFixed(digits).replace(/\.?0+$/, '')}µ${unit}`
  return `${(value * 1e9).toFixed(digits).replace(/\.?0+$/, '')}n${unit}`
}
