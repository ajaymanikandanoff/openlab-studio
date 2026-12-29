import { describe, expect, it } from 'vitest'
import type { PlacedComponent, Wire } from '../../../types'
import { buildNetlist, pinKey } from '../netlist'
import { runAcSweep } from '../acAnalysis'

describe('AC Frequency Sweep (Bode Plot)', () => {
  it('computes ~ -3 dB attenuation at cutoff fc = 1/(2πRC) for an RC low-pass filter', () => {
    const components: PlacedComponent[] = [
      { id: 'vac', kind: 'ac_source', label: 'VAC', x: 0, y: 0, rotation: 0, props: { amplitude: 1, frequency: 159 } },
      { id: 'r1', kind: 'resistor', label: 'R1', x: 0, y: 0, rotation: 0, props: { resistance: 1000 } },
      { id: 'c1', kind: 'capacitor', label: 'C1', x: 0, y: 0, rotation: 0, props: { capacitanceUf: 1 } },
      { id: 'g', kind: 'gnd', label: 'GND', x: 0, y: 0, rotation: 0, props: {} },
    ]
    const wires: Wire[] = [
      { id: 'w1', from: { componentId: 'vac', pinId: 'pos' }, to: { componentId: 'r1', pinId: 'a' } },
      { id: 'w2', from: { componentId: 'r1', pinId: 'b' }, to: { componentId: 'c1', pinId: 'a' } },
      { id: 'w3', from: { componentId: 'c1', pinId: 'b' }, to: { componentId: 'g', pinId: 'gnd' } },
      { id: 'w4', from: { componentId: 'vac', pinId: 'neg' }, to: { componentId: 'g', pinId: 'gnd' } },
    ]
    const netlist = buildNetlist(components, wires)
    const outNode = netlist.pinToNode[pinKey('c1', 'a')]
    const pts = runAcSweep(components, netlist, outNode, 159, 160, 2)
    expect(pts.length).toBe(2)
    // At fc ≈ 159.15 Hz, |H| = 1/sqrt(2) ≈ -3.01 dB, phase ≈ -45°
    expect(pts[0].magDb).toBeCloseTo(-3.01, 0)
    expect(pts[0].phaseDeg).toBeCloseTo(-45, 0)
  })
})
