import type { DiagnosticMessage, Netlist, PlacedComponent, SimulationResult } from '../../types'

/**
 * Deterministic rule-based circuit analyzer used both for the Diagnostics panel
 * and the offline AI Lab Mentor. Never throws; always returns actionable guidance.
 */
export function runDiagnostics(
  components: PlacedComponent[],
  netlist: Netlist,
  sim: SimulationResult,
): DiagnosticMessage[] {
  const msgs: DiagnosticMessage[] = []
  const now = Date.now()

  if (components.length === 0) {
    msgs.push({
      id: 'empty-canvas',
      severity: 'info',
      code: 'CIR-000',
      title: 'Empty workbench',
      detail: 'Drag components from the left library or load a prebuilt lab template to start simulating.',
      timestamp: now,
    })
    return msgs
  }

  // 1. Missing GND check
  if (!netlist.hasGround) {
    msgs.push({
      id: 'missing-gnd',
      severity: 'error',
      code: 'MNA-001',
      title: 'Missing Ground (GND) reference',
      detail:
        'Modified Nodal Analysis requires at least one Ground (node 0) symbol to solve node voltages.',
      fixLabel: 'Add GND symbol',
      fixAction: 'add_gnd',
      timestamp: now,
    })
  }

  // 2. Singular matrix error
  if (sim.singularMatrix && netlist.hasGround) {
    msgs.push({
      id: 'singular-matrix',
      severity: 'error',
      code: 'MNA-002',
      title: 'Singular Matrix / Convergence Error',
      detail:
        sim.errorMessage ??
        'A voltage source loop or direct short circuit prevented matrix factorization.',
      fixLabel: 'Reset Simulation',
      fixAction: 'reset_sim',
      timestamp: now,
    })
  }

  // 3. Floating nodes check (exclude intentionally unused MCU pins)
  const floatingImportant = netlist.floatingNodes.filter((nid) => {
    const pins = netlist.nodeToPins[nid] ?? []
    if (pins.length !== 1) return false
    const [cid] = pins[0].split(':')
    const comp = components.find((c) => c.id === cid)
    if (!comp) return false
    if (
      comp.kind.startsWith('arduino') ||
      comp.kind === 'esp32' ||
      comp.kind === 'microbit' ||
      comp.kind === 'hcsr04'
    ) {
      return false
    }
    return true
  })

  if (floatingImportant.length > 0) {
    const names = floatingImportant.map((n) => netlist.nodeNames[n] ?? `N${n}`).slice(0, 4).join(', ')
    msgs.push({
      id: 'floating-nodes',
      severity: 'warning',
      code: 'NET-003',
      title: `${floatingImportant.length} floating node${floatingImportant.length > 1 ? 's' : ''} detected`,
      detail: `Unconnected terminal(s) on net: ${names}. Wire them to complete the current path.`,
      nodeId: floatingImportant[0],
      timestamp: now,
    })
  }

  // 4. Component rating & safety violations
  for (const comp of components) {
    const tel = sim.componentTelemetry[comp.id]
    if (!tel) continue

    if (comp.kind === 'led' && tel.overloaded) {
      msgs.push({
        id: `led-over-${comp.id}`,
        severity: 'error',
        code: 'SAF-101',
        title: `${comp.label} overcurrent (${tel.currentMa.toFixed(1)} mA)`,
        detail: `Exceeds safe rating (${comp.props.maxCurrentMa ?? 25} mA). Add a 220Ω–330Ω series resistor to limit current.`,
        componentId: comp.id,
        fixLabel: 'Add 220Ω resistor',
        fixAction: 'add_led_resistor',
        timestamp: now,
      })
    } else if (comp.kind === 'led' && tel.reversed && Math.abs(tel.voltageDrop) > 1.5) {
      msgs.push({
        id: `led-rev-${comp.id}`,
        severity: 'info',
        code: 'SAF-102',
        title: `${comp.label} is reverse-biased`,
        detail: `Voltage across ${comp.label} is ${tel.voltageDrop.toFixed(2)} V (anode lower than cathode). Rotate or swap pins if you expect it to light.`,
        componentId: comp.id,
        fixLabel: 'Inspect',
        fixAction: 'open_inspector',
        timestamp: now,
      })
    }

    if (comp.kind === 'resistor' && tel.overloaded) {
      msgs.push({
        id: `res-over-${comp.id}`,
        severity: 'warning',
        code: 'SAF-201',
        title: `${comp.label} power rating exceeded (${tel.powerMw.toFixed(0)} mW)`,
        detail: `Rated at ${(Number(comp.props.wattage ?? 0.25) * 1000).toFixed(0)} mW. Increase resistance or wattage rating.`,
        componentId: comp.id,
        fixLabel: 'Inspect',
        fixAction: 'open_inspector',
        timestamp: now,
      })
    }

    if (
      (comp.kind === 'dc_source' || comp.kind === 'lab_supply' || comp.kind === 'battery') &&
      Math.abs(tel.currentMa) > 1500
    ) {
      msgs.push({
        id: `short-${comp.id}`,
        severity: 'error',
        code: 'SAF-301',
        title: `Short circuit on ${comp.label} (${(Math.abs(tel.currentMa) / 1000).toFixed(2)} A)`,
        detail: `Excessive current draw detected! Check for direct V+ to GND wiring.`,
        componentId: comp.id,
        timestamp: now,
      })
    }
  }

  if (msgs.length === 0 && sim.converged) {
    msgs.push({
      id: 'nominal',
      severity: 'info',
      code: 'SYS-OK',
      title: 'Circuit converged cleanly — all ratings nominal',
      detail: `Solved ${netlist.nodeCount} electrical nodes in ${sim.iterations} Newton-Raphson iteration${sim.iterations === 1 ? '' : 's'}.`,
      timestamp: now,
    })
  }

  return msgs
}
