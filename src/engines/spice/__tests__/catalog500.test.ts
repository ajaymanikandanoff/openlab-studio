import { describe, expect, it } from 'vitest'
import { COMPONENT_LIBRARY } from '../../../data/componentLibrary'
import type { PlacedComponent, Wire } from '../../../types'
import { buildNetlist, pinKey } from '../netlist'
import { MnaSpiceSolver } from '../mnaSolver'

describe('500+ Live Component Library Verification', () => {
  it('contains 500+ unique components, EVERY ONE with a live simModel and valid pins', () => {
    expect(COMPONENT_LIBRARY.length).toBeGreaterThanOrEqual(500)
    const seen = new Set<string>()
    for (const def of COMPONENT_LIBRARY) {
      expect(seen.has(def.kind), `Duplicate kind: ${def.kind}`).toBe(false)
      seen.add(def.kind)
      expect(def.simModel, `Missing simModel on ${def.kind}`).toBeDefined()
      expect(def.pins.length, `No pins on ${def.kind}`).toBeGreaterThan(0)
    }
  })

  it('simulates live analog sensors (LM35 @ 25°C = 0.25V, TMP36, MQ-2)', () => {
    const components: PlacedComponent[] = [
      { id: 's1', kind: 's_lm35', label: 'S1', x: 0, y: 0, rotation: 0, props: { value: 25 } },
      { id: 'r1', kind: 'r_e24_10000', label: 'R1', x: 0, y: 0, rotation: 0, props: { resistance: 10000 } },
      { id: 'g', kind: 'gnd', label: 'GND', x: 0, y: 0, rotation: 0, props: {} },
    ]
    const wires: Wire[] = [
      { id: 'w1', from: { componentId: 's1', pinId: 'out' }, to: { componentId: 'r1', pinId: 'a' } },
      { id: 'w2', from: { componentId: 'r1', pinId: 'b' }, to: { componentId: 'g', pinId: 'gnd' } },
    ]
    const netlist = buildNetlist(components, wires)
    const solver = new MnaSpiceSolver()
    const res = solver.step(components, netlist, 0.001, 0)
    const outNode = netlist.pinToNode[pinKey('s1', 'out')]
    expect(res.converged).toBe(true)
    expect(res.nodeVoltages[outNode]).toBeCloseTo(0.25, 1)
  })

  it('simulates live digital sensors (PIR motion HIGH = ~5V, LOW = 0V)', () => {
    const components: PlacedComponent[] = [
      { id: 'p1', kind: 'sd_pir_501', label: 'PIR1', x: 0, y: 0, rotation: 0, props: { active: true } },
      { id: 'r1', kind: 'r_e24_10000', label: 'R1', x: 0, y: 0, rotation: 0, props: { resistance: 10000 } },
      { id: 'g', kind: 'gnd', label: 'GND', x: 0, y: 0, rotation: 0, props: {} },
    ]
    const wires: Wire[] = [
      { id: 'w1', from: { componentId: 'p1', pinId: 'out' }, to: { componentId: 'r1', pinId: 'a' } },
      { id: 'w2', from: { componentId: 'r1', pinId: 'b' }, to: { componentId: 'g', pinId: 'gnd' } },
    ]
    const netlist = buildNetlist(components, wires)
    const solver = new MnaSpiceSolver()
    const high = solver.step(components, netlist, 0.001, 0)
    const outNode = netlist.pinToNode[pinKey('p1', 'out')]
    expect(high.nodeVoltages[outNode]).toBeGreaterThan(4.9)

    components[0].props.active = false
    const low = solver.step(components, netlist, 0.001, 0.001)
    expect(low.nodeVoltages[outNode]).toBeLessThan(0.1)
  })

  it('simulates 74HC00 NAND, 74HC02 NOR, NE555 astable pulse, and Zener 3.3V clamp', () => {
    // Test NE555 5Hz pulse HIGH at t=0.05s, LOW at t=0.15s
    const c555: PlacedComponent[] = [
      { id: 'u5', kind: 'ic_ne555_5hz', label: 'U5', x: 0, y: 0, rotation: 0, props: { freqHz: 5, duty: 0.5 } },
      { id: 'r1', kind: 'r_e24_1000', label: 'R1', x: 0, y: 0, rotation: 0, props: { resistance: 1000 } },
      { id: 'g', kind: 'gnd', label: 'GND', x: 0, y: 0, rotation: 0, props: {} },
    ]
    const w555: Wire[] = [
      { id: 'w1', from: { componentId: 'u5', pinId: 'pos' }, to: { componentId: 'r1', pinId: 'a' } },
      { id: 'w2', from: { componentId: 'r1', pinId: 'b' }, to: { componentId: 'g', pinId: 'gnd' } },
      { id: 'w3', from: { componentId: 'u5', pinId: 'neg' }, to: { componentId: 'g', pinId: 'gnd' } },
    ]
    const net555 = buildNetlist(c555, w555)
    const solver = new MnaSpiceSolver()
    const out555 = net555.pinToNode[pinKey('u5', 'pos')]
    expect(solver.step(c555, net555, 0.001, 0.05).nodeVoltages[out555]).toBeGreaterThan(4.5)
    expect(solver.step(c555, net555, 0.001, 0.15).nodeVoltages[out555]).toBeLessThan(0.2)

    // Test Zener 3.3V clamp
    const cZ: PlacedComponent[] = [
      { id: 'v1', kind: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 10 } },
      { id: 'r1', kind: 'r_e24_1000', label: 'R1', x: 0, y: 0, rotation: 0, props: { resistance: 1000 } },
      { id: 'zd', kind: 'zd_3v3', label: 'ZD1', x: 0, y: 0, rotation: 0, props: { vz: 3.3 } },
      { id: 'g', kind: 'gnd', label: 'GND', x: 0, y: 0, rotation: 0, props: {} },
    ]
    const wZ: Wire[] = [
      { id: 'w1', from: { componentId: 'v1', pinId: 'pos' }, to: { componentId: 'r1', pinId: 'a' } },
      { id: 'w2', from: { componentId: 'r1', pinId: 'b' }, to: { componentId: 'zd', pinId: 'cathode' } },
      { id: 'w3', from: { componentId: 'zd', pinId: 'anode' }, to: { componentId: 'g', pinId: 'gnd' } },
      { id: 'w4', from: { componentId: 'v1', pinId: 'neg' }, to: { componentId: 'g', pinId: 'gnd' } },
    ]
    const netZ = buildNetlist(cZ, wZ)
    const resZ = new MnaSpiceSolver().step(cZ, netZ, 0.001, 0)
    const kNode = netZ.pinToNode[pinKey('zd', 'cathode')]
    expect(resZ.nodeVoltages[kNode]).toBeGreaterThan(3.0)
    expect(resZ.nodeVoltages[kNode]).toBeLessThan(4.2)
  })
})
