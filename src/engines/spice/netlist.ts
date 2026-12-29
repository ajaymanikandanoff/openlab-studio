import type { Netlist, PlacedComponent, Wire } from '../../types'
import { getComponentDef } from '../../data/componentLibrary'

export function pinKey(componentId: string, pinId: string): string {
  return `${componentId}:${pinId}`
}

/**
 * Union-Find netlist builder that groups electrically connected pins into integer nodes.
 * Ground node (any pin connected to a `gnd` component or explicit MCU GND? Only explicit `gnd` component
 * forces node 0 so "Missing GND" diagnostics catch ungrounded circuits accurately.)
 */
export function buildNetlist(components: PlacedComponent[], wires: Wire[]): Netlist {
  const parent = new Map<string, string>()

  const find = (k: string): string => {
    let root = k
    while (parent.get(root) !== root) {
      const next = parent.get(root)
      if (!next) {
        parent.set(root, root)
        return root
      }
      root = next
    }
    let cur = k
    while (parent.get(cur) !== root) {
      const next = parent.get(cur)!
      parent.set(cur, root)
      cur = next
    }
    return root
  }

  const union = (a: string, b: string) => {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) {
      parent.set(ra, rb)
    }
  }

  // Register every pin on every component
  const validPins = new Set<string>()
  const gndPinKeys: string[] = []

  for (const comp of components) {
    const def = getComponentDef(comp.kind)
    for (const pin of def.pins) {
      const k = pinKey(comp.id, pin.id)
      parent.set(k, k)
      validPins.add(k)
      if (comp.kind === 'gnd') {
        gndPinKeys.push(k)
      }
    }
  }

  // Union all wired endpoints
  for (const wire of wires) {
    const a = pinKey(wire.from.componentId, wire.from.pinId)
    const b = pinKey(wire.to.componentId, wire.to.pinId)
    if (validPins.has(a) && validPins.has(b)) {
      union(a, b)
    }
  }

  // All GND symbols share the same reference node 0
  const hasGround = gndPinKeys.length > 0
  let gndRoot: string | null = null
  if (hasGround) {
    for (let i = 1; i < gndPinKeys.length; i++) {
      union(gndPinKeys[0], gndPinKeys[i])
    }
    gndRoot = find(gndPinKeys[0])
  }

  // Assign deterministic integer IDs (0 = GND, 1..N = other nets)
  const rootToNode = new Map<string, number>()
  if (gndRoot !== null) {
    rootToNode.set(gndRoot, 0)
  }

  let nextNode = 1
  const pinToNode: Record<string, number> = {}
  const nodeToPins: Record<number, string[]> = {}

  for (const k of validPins) {
    const r = find(k)
    let nodeId = rootToNode.get(r)
    if (nodeId === undefined) {
      nodeId = nextNode++
      rootToNode.set(r, nodeId)
    }
    pinToNode[k] = nodeId
    if (!nodeToPins[nodeId]) {
      nodeToPins[nodeId] = []
    }
    nodeToPins[nodeId].push(k)
  }

  // Generate friendly net names (e.g., GND, D13, 5V, N01)
  const compById = new Map<string, PlacedComponent>()
  for (const c of components) compById.set(c.id, c)

  const nodeNames: Record<number, string> = {}
  const floatingNodes: number[] = []

  for (const [nodeIdStr, pins] of Object.entries(nodeToPins)) {
    const nodeId = Number(nodeIdStr)
    if (nodeId === 0) {
      nodeNames[0] = 'GND'
      continue
    }
    if (pins.length === 1) {
      floatingNodes.push(nodeId)
    }
    // Prefer MCU / power / labeled pin name if present
    let chosen: string | null = null
    for (const pk of pins) {
      const [cid, pid] = pk.split(':')
      const comp = compById.get(cid)
      if (!comp) continue
      if (comp.kind.startsWith('arduino') || comp.kind === 'esp32' || comp.kind === 'microbit') {
        chosen = pid
        break
      }
      if (comp.kind === 'hcsr04' && (pid === 'TRIG' || pid === 'ECHO')) {
        chosen = pid
        break
      }
    }
    nodeNames[nodeId] = chosen ?? `N${String(nodeId).padStart(2, '0')}`
  }

  // Deduplicate node names so probe dropdowns stay unambiguous
  const seenNames = new Map<string, number>()
  for (const [nodeIdStr, name] of Object.entries(nodeNames)) {
    const nodeId = Number(nodeIdStr)
    if (nodeId === 0) continue
    const count = seenNames.get(name) ?? 0
    seenNames.set(name, count + 1)
    if (count > 0) {
      nodeNames[nodeId] = `${name}_${count + 1}`
    }
  }

  return {
    pinToNode,
    nodeNames,
    nodeCount: nextNode - (hasGround ? 0 : 1),
    hasGround,
    nodeToPins,
    floatingNodes,
  }
}
