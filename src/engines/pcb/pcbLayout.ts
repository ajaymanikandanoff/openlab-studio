import type { Netlist, PlacedComponent } from '../../types'
import { getComponentDef } from '../../data/componentLibrary'
import { pinKey } from '../spice/netlist'

export interface PcbFootprint {
  compId: string
  label: string
  footprint: string
  x: number
  y: number
  w: number
  h: number
  pads: { pinId: string; label: string; dx: number; dy: number; net: number }[]
}

export interface PcbTrace {
  id: string
  net: number
  layer: 'F.Cu' | 'B.Cu'
  points: { x: number; y: number }[]
  width: number
}

export interface PcbDrcViolation {
  id: string
  severity: 'error' | 'warning'
  message: string
}

/** Generate auto-placed PCB footprints from the live schematic components & netlist */
export function generatePcbFootprints(
  components: PlacedComponent[],
  netlist: Netlist,
): PcbFootprint[] {
  const realParts = components.filter((c) => c.kind !== 'gnd')
  const cols = Math.max(2, Math.ceil(Math.sqrt(realParts.length)))
  return realParts.map((c, idx) => {
    const def = getComponentDef(c.kind)
    const col = idx % cols
    const row = Math.floor(idx / cols)
    const isMcu = c.kind.startsWith('arduino') || c.kind === 'esp32' || c.kind === 'microbit'
    const w = isMcu ? 120 : c.kind === 'hcsr04' ? 92 : 58
    const h = isMcu ? 140 : c.kind === 'hcsr04' ? 48 : 34
    const x = 90 + col * 165
    const y = 90 + row * 125

    const pads = def.pins.map((p, pIdx) => {
      const side = p.direction === 'right' ? 1 : p.direction === 'left' ? -1 : 0
      const dx = side !== 0 ? (side * w) / 2 - side * 8 : -w / 2 + 14 + (pIdx * (w - 28)) / Math.max(1, def.pins.length - 1)
      const dy = side !== 0 ? -h / 2 + 20 + (pIdx % 7) * 16 : p.direction === 'top' ? -h / 2 + 8 : h / 2 - 8
      return {
        pinId: p.id,
        label: p.label,
        dx,
        dy,
        net: netlist.pinToNode[pinKey(c.id, p.id)] ?? -1,
      }
    })

    return {
      compId: c.id,
      label: c.label,
      footprint: def.footprint,
      x,
      y,
      w,
      h,
      pads,
    }
  })
}

/** Auto-route simple orthogonal copper traces grouped by net */
export function autoRoutePcbTraces(footprints: PcbFootprint[]): PcbTrace[] {
  const byNet = new Map<number, { x: number; y: number }[]>()
  for (const fp of footprints) {
    for (const pad of fp.pads) {
      if (pad.net < 0) continue
      const arr = byNet.get(pad.net) ?? []
      arr.push({ x: fp.x + pad.dx, y: fp.y + pad.dy })
      byNet.set(pad.net, arr)
    }
  }

  const traces: PcbTrace[] = []
  let idx = 0
  for (const [net, pts] of byNet.entries()) {
    if (pts.length < 2) continue
    const layer: 'F.Cu' | 'B.Cu' = net === 0 ? 'B.Cu' : idx % 2 === 0 ? 'F.Cu' : 'B.Cu'
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      const midX = (a.x + b.x) / 2
      traces.push({
        id: `tr_${net}_${i}`,
        net,
        layer,
        width: net === 0 ? 3 : 2,
        points: [a, { x: midX, y: a.y }, { x: midX, y: b.y }, b],
      })
    }
    idx++
  }
  return traces
}

/** Check basic PCB Design Rule Checks (overlapping courtyards, board bounds, unrouted nets) */
export function runPcbDrc(
  footprints: PcbFootprint[],
  traces: PcbTrace[],
  boardW: number,
  boardH: number,
): PcbDrcViolation[] {
  const violations: PcbDrcViolation[] = []

  // Bounds check
  for (const fp of footprints) {
    if (
      fp.x - fp.w / 2 < 10 ||
      fp.x + fp.w / 2 > boardW - 10 ||
      fp.y - fp.h / 2 < 10 ||
      fp.y + fp.h / 2 > boardH - 10
    ) {
      violations.push({
        id: `bound-${fp.compId}`,
        severity: 'error',
        message: `${fp.label} courtyard extends past board edge outline.`,
      })
    }
  }

  // Courtyard overlap check
  for (let i = 0; i < footprints.length; i++) {
    for (let j = i + 1; j < footprints.length; j++) {
      const a = footprints[i]
      const b = footprints[j]
      const overlapX = Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 4
      const overlapY = Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 4
      if (overlapX && overlapY) {
        violations.push({
          id: `overlap-${a.compId}-${b.compId}`,
          severity: 'error',
          message: `Footprint overlap between ${a.label} and ${b.label}.`,
        })
      }
    }
  }

  // Check multi-pad nets have routed traces
  const routedNets = new Set(traces.map((t) => t.net))
  const padCounts = new Map<number, number>()
  for (const fp of footprints) {
    for (const pad of fp.pads) {
      if (pad.net >= 0) padCounts.set(pad.net, (padCounts.get(pad.net) ?? 0) + 1)
    }
  }
  let unrouted = 0
  for (const [net, count] of padCounts.entries()) {
    if (count >= 2 && !routedNets.has(net)) unrouted++
  }
  if (unrouted > 0) {
    violations.push({
      id: 'unrouted-nets',
      severity: 'warning',
      message: `${unrouted} electrical net${unrouted > 1 ? 's' : ''} have unrouted airwires — click Auto-Route.`,
    })
  }

  return violations
}
