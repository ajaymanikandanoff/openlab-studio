import { describe, expect, it } from 'vitest'
import type { PlacedComponent, Wire } from '../../../types'
import { buildNetlist, pinKey } from '../netlist'
import { MnaSpiceSolver } from '../mnaSolver'
import { runDiagnostics } from '../diagnostics'

describe('MNA SPICE Solver', () => {
  it('solves a 5V 10kΩ/10kΩ voltage divider to 2.500V', () => {
    const components: PlacedComponent[] = [
      { id: 'v1', kind: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'r1', kind: 'resistor', label: 'R1', x: 0, y: 0, rotation: 0, props: { resistance: 10000 } },
      { id: 'r2', kind: 'resistor', label: 'R2', x: 0, y: 0, rotation: 0, props: { resistance: 10000 } },
      { id: 'g', kind: 'gnd', label: 'GND', x: 0, y: 0, rotation: 0, props: {} },
    ]
    const wires: Wire[] = [
      { id: 'w1', from: { componentId: 'v1', pinId: 'pos' }, to: { componentId: 'r1', pinId: 'a' } },
      { id: 'w2', from: { componentId: 'r1', pinId: 'b' }, to: { componentId: 'r2', pinId: 'a' } },
      { id: 'w3', from: { componentId: 'r2', pinId: 'b' }, to: { componentId: 'g', pinId: 'gnd' } },
      { id: 'w4', from: { componentId: 'v1', pinId: 'neg' }, to: { componentId: 'g', pinId: 'gnd' } },
    ]
    const netlist = buildNetlist(components, wires)
    const solver = new MnaSpiceSolver()
    const res = solver.step(components, netlist, 0.001, 0)
    expect(res.converged).toBe(true)
    const midNode = netlist.pinToNode[pinKey('r1', 'b')]
    expect(res.nodeVoltages[midNode]).toBeCloseTo(2.5, 4)
    expect(res.componentTelemetry.r1.currentMa).toBeCloseTo(0.25, 3)
  })

  it('tracks RC charging transient close to analytical V0*(1 - e^(-t/RC))', () => {
    const components: PlacedComponent[] = [
      { id: 'v1', kind: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'r1', kind: 'resistor', label: 'R1', x: 0, y: 0, rotation: 0, props: { resistance: 1000 } },
      { id: 'c1', kind: 'capacitor', label: 'C1', x: 0, y: 0, rotation: 0, props: { capacitanceUf: 1 } },
      { id: 'g', kind: 'gnd', label: 'GND', x: 0, y: 0, rotation: 0, props: {} },
    ]
    const wires: Wire[] = [
      { id: 'w1', from: { componentId: 'v1', pinId: 'pos' }, to: { componentId: 'r1', pinId: 'a' } },
      { id: 'w2', from: { componentId: 'r1', pinId: 'b' }, to: { componentId: 'c1', pinId: 'a' } },
      { id: 'w3', from: { componentId: 'c1', pinId: 'b' }, to: { componentId: 'g', pinId: 'gnd' } },
      { id: 'w4', from: { componentId: 'v1', pinId: 'neg' }, to: { componentId: 'g', pinId: 'gnd' } },
    ]
    const netlist = buildNetlist(components, wires)
    const solver = new MnaSpiceSolver()
    const dt = 0.00001 // 10 µs for accurate Backward-Euler integration
    const steps = 100 // t = 1 ms = 1 time constant τ
    let res = solver.step(components, netlist, dt, 0)
    for (let i = 1; i < steps; i++) {
      res = solver.step(components, netlist, dt, i * dt)
    }
    const vcNode = netlist.pinToNode[pinKey('c1', 'a')]
    const expected = 5 * (1 - Math.exp(-1)) // ≈ 3.1606 V
    expect(res.nodeVoltages[vcNode]).toBeCloseTo(expected, 1)
  })

  it('models forward silicon diode drop around ~0.6–0.75V', () => {
    const components: PlacedComponent[] = [
      { id: 'v1', kind: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'd1', kind: 'diode', label: 'D1', x: 0, y: 0, rotation: 0, props: { vf: 0.7 } },
      { id: 'r1', kind: 'resistor', label: 'R1', x: 0, y: 0, rotation: 0, props: { resistance: 1000 } },
      { id: 'g', kind: 'gnd', label: 'GND', x: 0, y: 0, rotation: 0, props: {} },
    ]
    const wires: Wire[] = [
      { id: 'w1', from: { componentId: 'v1', pinId: 'pos' }, to: { componentId: 'd1', pinId: 'anode' } },
      { id: 'w2', from: { componentId: 'd1', pinId: 'cathode' }, to: { componentId: 'r1', pinId: 'a' } },
      { id: 'w3', from: { componentId: 'r1', pinId: 'b' }, to: { componentId: 'g', pinId: 'gnd' } },
      { id: 'w4', from: { componentId: 'v1', pinId: 'neg' }, to: { componentId: 'g', pinId: 'gnd' } },
    ]
    const netlist = buildNetlist(components, wires)
    const solver = new MnaSpiceSolver()
    const res = solver.step(components, netlist, 0.001, 0)
    expect(res.converged).toBe(true)
    const vd = res.componentTelemetry.d1.voltageDrop
    expect(vd).toBeGreaterThan(0.55)
    expect(vd).toBeLessThan(0.85)
  })

  it('solves an inverting LM741 op-amp amplifier with Av = -10', () => {
    const components: PlacedComponent[] = [
      { id: 'v1', kind: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 0.5 } },
      { id: 'rin', kind: 'resistor', label: 'Rin', x: 0, y: 0, rotation: 0, props: { resistance: 1000 } },
      { id: 'rf', kind: 'resistor', label: 'Rf', x: 0, y: 0, rotation: 0, props: { resistance: 10000 } },
      { id: 'u1', kind: 'opamp', label: 'U1', x: 0, y: 0, rotation: 0, props: { gain: 100000, vSat: 13.5 } },
      { id: 'g', kind: 'gnd', label: 'GND', x: 0, y: 0, rotation: 0, props: {} },
    ]
    const wires: Wire[] = [
      { id: 'w1', from: { componentId: 'v1', pinId: 'pos' }, to: { componentId: 'rin', pinId: 'a' } },
      { id: 'w2', from: { componentId: 'rin', pinId: 'b' }, to: { componentId: 'u1', pinId: 'in_neg' } },
      { id: 'w3', from: { componentId: 'u1', pinId: 'in_neg' }, to: { componentId: 'rf', pinId: 'a' } },
      { id: 'w4', from: { componentId: 'rf', pinId: 'b' }, to: { componentId: 'u1', pinId: 'out' } },
      { id: 'w5', from: { componentId: 'u1', pinId: 'in_pos' }, to: { componentId: 'g', pinId: 'gnd' } },
      { id: 'w6', from: { componentId: 'v1', pinId: 'neg' }, to: { componentId: 'g', pinId: 'gnd' } },
    ]
    const netlist = buildNetlist(components, wires)
    const solver = new MnaSpiceSolver()
    const res = solver.step(components, netlist, 0.001, 0)
    const vOutNode = netlist.pinToNode[pinKey('u1', 'out')]
    expect(res.nodeVoltages[vOutNode]).toBeCloseTo(-5.0, 2)
  })

  it('flags missing GND reference in diagnostics', () => {
    const components: PlacedComponent[] = [
      { id: 'v1', kind: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'r1', kind: 'resistor', label: 'R1', x: 0, y: 0, rotation: 0, props: { resistance: 1000 } },
    ]
    const netlist = buildNetlist(components, [])
    const solver = new MnaSpiceSolver()
    const res = solver.step(components, netlist, 0.001, 0)
    const diags = runDiagnostics(components, netlist, res)
    expect(diags.some((d) => d.code === 'MNA-001')).toBe(true)
  })
})
