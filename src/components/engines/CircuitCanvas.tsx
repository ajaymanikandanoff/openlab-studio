import React, { useEffect, useRef, useState } from 'react'
import { Box, Cpu, Maximize2, Minus, Plus, Waypoints } from 'lucide-react'
import type { ComponentKind, PlacedComponent, Wire, WireEndpoint } from '../../types'
import { getComponentDef, getPinWorldPos } from '../../data/componentLibrary'
import { pinKey } from '../../engines/spice/netlist'
import { useLabStore } from '../../store/useLabStore'
import type { OrchestratorSnapshot } from '../../engines/orchestrator'
import { ComponentSymbol, GRID_PX } from './CircuitSymbols'

interface CircuitCanvasProps {
  snap: OrchestratorSnapshot
}

function buildManhattanPath(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  customMidX?: number,
): string {
  const x1 = ax * GRID_PX
  const y1 = ay * GRID_PX
  const x2 = bx * GRID_PX
  const y2 = by * GRID_PX
  if (customMidX !== undefined) {
    const mx = customMidX * GRID_PX
    return `M${x1},${y1} L${mx},${y1} L${mx},${y2} L${x2},${y2}`
  }
  if (Math.abs(y1 - y2) < 1 || Math.abs(x1 - x2) < 1) {
    return `M${x1},${y1} L${x2},${y2}`
  }
  const mx = (x1 + x2) / 2
  return `M${x1},${y1} L${mx},${y1} L${mx},${y2} L${x2},${y2}`
}

function voltageColor(v: number | undefined, fallback?: string): string {
  if (v === undefined || !Number.isFinite(v)) return fallback ?? 'var(--wire-neutral)'
  if (Math.abs(v) < 0.15) return 'var(--wire-gnd)'
  if (v >= 3.0) return 'var(--wire-high)'
  if (v <= -0.5) return 'var(--ch2)'
  return 'var(--wire-analog)'
}

export const CircuitCanvas: React.FC<CircuitCanvasProps> = ({ snap }) => {
  const {
    components,
    wires,
    selectedComponentId,
    selectedWireId,
    pendingWireFrom,
    selectComponent,
    selectWire,
    setPendingWireFrom,
    addComponent,
    moveComponent,
    rotateComponent,
    deleteComponent,
    deleteWire,
    addWire,
    updateComponentProp,
    circuitView,
    setCircuitView,
  } = useLabStore()

  const svgRef = useRef<SVGSVGElement>(null)
  const [zoom, setZoom] = useState(1.15)
  const [pan, setPan] = useState({ x: 30, y: 20 })
  const [isPanning, setIsPanning] = useState(false)
  const panStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 })
  const dragCompRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null)
  const [mouseGrid, setMouseGrid] = useState({ x: 0, y: 0 })
  const [hoverPin, setHoverPin] = useState<{ label: string; net: string; voltage: string; x: number; y: number } | null>(null)

  const clientToGrid = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    const wx = (clientX - rect.left - pan.x) / zoom
    const wy = (clientY - rect.top - pan.y) / zoom
    return { x: Math.round(wx / GRID_PX), y: Math.round(wy / GRID_PX) }
  }

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'Escape') {
        setPendingWireFrom(null)
        selectComponent(null)
        selectWire(null)
      } else if ((e.key === 'r' || e.key === 'R') && selectedComponentId) {
        rotateComponent(selectedComponentId)
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedComponentId) deleteComponent(selectedComponentId)
        else if (selectedWireId) deleteWire(selectedWireId)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedComponentId, selectedWireId, setPendingWireFrom, selectComponent, selectWire, rotateComponent, deleteComponent, deleteWire])

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault()
    const delta = e.deltaY < 0 ? 1.1 : 0.91
    setZoom((z) => Math.max(0.45, Math.min(2.8, z * delta)))
  }

  const handleBgMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0 && !pendingWireFrom) {
      selectComponent(null)
      selectWire(null)
    }
    if (e.button === 0 || e.button === 1) {
      setIsPanning(true)
      panStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y }
    }
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    const gp = clientToGrid(e.clientX, e.clientY)
    setMouseGrid(gp)

    if (dragCompRef.current) {
      const d = dragCompRef.current
      const nx = d.origX + Math.round((e.clientX - d.startX) / (zoom * GRID_PX))
      const ny = d.origY + Math.round((e.clientY - d.startY) / (zoom * GRID_PX))
      moveComponent(d.id, nx, ny, false)
      return
    }
    if (isPanning) {
      setPan({
        x: panStartRef.current.panX + (e.clientX - panStartRef.current.x),
        y: panStartRef.current.panY + (e.clientY - panStartRef.current.y),
      })
    }
  }

  const handleMouseUp = () => {
    if (dragCompRef.current) {
      const c = components.find((x) => x.id === dragCompRef.current!.id)
      if (c && (c.x !== dragCompRef.current.origX || c.y !== dragCompRef.current.origY)) {
        moveComponent(c.id, c.x, c.y, true)
      }
      dragCompRef.current = null
    }
    setIsPanning(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const kind = e.dataTransfer.getData('application/openlab-component') as ComponentKind
    if (!kind) return
    const gp = clientToGrid(e.clientX, e.clientY)
    addComponent(kind, gp.x, gp.y)
  }

  const handlePinClick = (e: React.MouseEvent, ep: WireEndpoint) => {
    e.stopPropagation()
    if (!pendingWireFrom) {
      setPendingWireFrom(ep)
    } else if (
      pendingWireFrom.componentId === ep.componentId &&
      pendingWireFrom.pinId === ep.pinId
    ) {
      setPendingWireFrom(null)
    } else {
      addWire(pendingWireFrom, ep)
    }
  }

  const handleCompMouseDown = (e: React.MouseEvent, comp: PlacedComponent) => {
    e.stopPropagation()
    if (e.detail === 2 && (comp.kind === 'switch' || comp.kind === 'pushbutton')) {
      updateComponentProp(comp.id, 'closed', !comp.props.closed)
      return
    }
    selectComponent(comp.id)
    dragCompRef.current = {
      id: comp.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: comp.x,
      origY: comp.y,
    }
  }

  const handleFitView = () => {
    if (components.length === 0) {
      setZoom(1.1)
      setPan({ x: 30, y: 20 })
      return
    }
    const xs = components.map((c) => c.x * GRID_PX)
    const ys = components.map((c) => c.y * GRID_PX)
    const minX = Math.min(...xs) - 100
    const maxX = Math.max(...xs) + 140
    const minY = Math.min(...ys) - 100
    const maxY = Math.max(...ys) + 120
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return
    const sx = rect.width / (maxX - minX)
    const sy = rect.height / (maxY - minY)
    const z = Math.max(0.55, Math.min(1.6, Math.min(sx, sy) * 0.9))
    setZoom(z)
    setPan({
      x: rect.width / 2 - ((minX + maxX) / 2) * z,
      y: rect.height / 2 - ((minY + maxY) / 2) * z,
    })
  }

  // Compute junction dots (pins where 3+ wire endpoints converge)
  const degreeMap = new Map<string, number>()
  for (const w of wires) {
    const ka = pinKey(w.from.componentId, w.from.pinId)
    const kb = pinKey(w.to.componentId, w.to.pinId)
    degreeMap.set(ka, (degreeMap.get(ka) ?? 0) + 1)
    degreeMap.set(kb, (degreeMap.get(kb) ?? 0) + 1)
  }

  const compMap = new Map<string, PlacedComponent>()
  for (const c of components) compMap.set(c.id, c)

  const renderWire = (w: Wire) => {
    const ca = compMap.get(w.from.componentId)
    const cb = compMap.get(w.to.componentId)
    if (!ca || !cb) return null
    const pa = getPinWorldPos(ca, w.from.pinId)
    const pb = getPinWorldPos(cb, w.to.pinId)
    const nid = snap.netlist.pinToNode[pinKey(w.from.componentId, w.from.pinId)]
    const v = nid !== undefined ? snap.sim.nodeVoltages[nid] : undefined
    const d = buildManhattanPath(pa.x, pa.y, pb.x, pb.y, w.midX)
    const isSel = selectedWireId === w.id
    const stroke = isSel ? 'var(--accent)' : voltageColor(v, w.color)
    return (
      <g key={w.id} onClick={(e) => { e.stopPropagation(); selectWire(w.id) }} className="cursor-pointer">
        {/* Invisible wider hit area */}
        <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
        <path
          d={d}
          fill="none"
          stroke={stroke}
          strokeWidth={isSel ? 3 : 2.1}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
    )
  }

  // Pending wire preview
  let pendingPath: string | null = null
  if (pendingWireFrom) {
    const ca = compMap.get(pendingWireFrom.componentId)
    if (ca) {
      const pa = getPinWorldPos(ca, pendingWireFrom.pinId)
      pendingPath = buildManhattanPath(pa.x, pa.y, mouseGrid.x, mouseGrid.y)
    }
  }

  return (
    <div
      className="relative flex-1 overflow-hidden canvas-dots"
      style={{
        backgroundSize: `${GRID_PX * zoom}px ${GRID_PX * zoom}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <svg
        ref={svgRef}
        className="w-full h-full block"
        style={{ cursor: pendingWireFrom ? 'crosshair' : isPanning ? 'grabbing' : 'grab' }}
        onWheel={handleWheel}
        onMouseDown={handleBgMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Wires behind components */}
          {wires.map(renderWire)}

          {/* Pending wire rubber-band */}
          {pendingPath && (
            <path
              d={pendingPath}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2}
              strokeDasharray="5 4"
              pointerEvents="none"
            />
          )}

          {/* Components */}
          {components.map((comp) => {
            const def = getComponentDef(comp.kind)
            const tel = snap.sim.componentTelemetry[comp.id]
            const isSel = selectedComponentId === comp.id
            return (
              <g
                key={comp.id}
                transform={`translate(${comp.x * GRID_PX}, ${comp.y * GRID_PX}) rotate(${comp.rotation})`}
                onMouseDown={(e) => handleCompMouseDown(e, comp)}
                className="cursor-move"
              >
                <ComponentSymbol comp={comp} telemetry={tel} selected={isSel} />
                {/* Pins (interactive terminals) */}
                {def.pins.map((pin) => {
                  const pk = pinKey(comp.id, pin.id)
                  const nid = snap.netlist.pinToNode[pk]
                  const netName = nid !== undefined ? snap.netlist.nodeNames[nid] : 'NC'
                  const v = nid !== undefined ? snap.sim.nodeVoltages[nid] : undefined
                  const isStart =
                    pendingWireFrom?.componentId === comp.id && pendingWireFrom?.pinId === pin.id
                  const isJunction = (degreeMap.get(pk) ?? 0) >= 2
                  return (
                    <circle
                      key={pin.id}
                      cx={pin.x * GRID_PX}
                      cy={pin.y * GRID_PX}
                      r={isStart ? 5.5 : isJunction ? 4 : 3.6}
                      fill={isStart ? 'var(--accent)' : isJunction ? voltageColor(v) : 'var(--bg-panel)'}
                      stroke={isStart ? '#fff' : voltageColor(v)}
                      strokeWidth={1.6}
                      className="cursor-crosshair"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => handlePinClick(e, { componentId: comp.id, pinId: pin.id })}
                      onMouseEnter={() => {
                        const wp = getPinWorldPos(comp, pin.id)
                        setHoverPin({
                          label: `${comp.label}.${pin.label}`,
                          net: netName,
                          voltage: v !== undefined ? `${v.toFixed(3)} V` : '—',
                          x: wp.x * GRID_PX * zoom + pan.x,
                          y: wp.y * GRID_PX * zoom + pan.y,
                        })
                      }}
                      onMouseLeave={() => setHoverPin(null)}
                    />
                  )
                })}
              </g>
            )
          })}
        </g>
      </svg>

      {/* Hover Pin Tooltip */}
      {hoverPin && (
        <div
          className="absolute pointer-events-none px-2 py-1 rounded border font-mono-num text-[11px] z-30"
          style={{
            left: hoverPin.x + 12,
            top: hoverPin.y - 28,
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          <span style={{ color: 'var(--text-primary)' }}>{hoverPin.label}</span>
          <span style={{ color: 'var(--text-muted)' }}> · {hoverPin.net} · </span>
          <span style={{ color: 'var(--accent)' }}>{hoverPin.voltage}</span>
        </div>
      )}

      {/* Floating Top-Left View Mode Switcher */}
      <div
        className="absolute top-3 left-3 flex items-center gap-0.5 p-0.5 rounded-lg border z-20"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <button
          onClick={() => setCircuitView('schematic')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors"
          style={{
            backgroundColor: circuitView === 'schematic' ? 'var(--accent-soft)' : 'transparent',
            color: circuitView === 'schematic' ? 'var(--accent)' : 'var(--text-secondary)',
          }}
        >
          <Waypoints className="w-3.5 h-3.5" /> Schematic
        </button>
        <button
          onClick={() => setCircuitView('breadboard')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors"
          style={{
            backgroundColor: circuitView === 'breadboard' ? 'var(--accent-soft)' : 'transparent',
            color: circuitView === 'breadboard' ? 'var(--accent)' : 'var(--text-secondary)',
          }}
        >
          <Cpu className="w-3.5 h-3.5" /> Breadboard
        </button>
        <button
          onClick={() => setCircuitView('bench3d')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors"
          style={{
            backgroundColor: circuitView === 'bench3d' ? 'var(--accent-soft)' : 'transparent',
            color: circuitView === 'bench3d' ? 'var(--accent)' : 'var(--text-secondary)',
          }}
        >
          <Box className="w-3.5 h-3.5" /> 3D Bench
        </button>
      </div>

      {/* Wiring hint banner */}
      {pendingWireFrom && (
        <div
          className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full border text-[11.5px] font-medium z-20"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          Routing wire from <span className="font-mono-num">{pendingWireFrom.componentId}:{pendingWireFrom.pinId}</span> — click target pin or Esc to cancel
        </div>
      )}

      {/* Floating Bottom-Right Zoom Controls */}
      <div
        className="absolute bottom-3 right-3 flex items-center gap-0.5 p-1 rounded-lg border z-20"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <button onClick={() => setZoom((z) => Math.max(0.45, z * 0.85))} className="btn-icon w-6 h-6" title="Zoom out">
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="font-mono-num text-[11px] w-10 text-center" style={{ color: 'var(--text-secondary)' }}>
          {Math.round(zoom * 100)}%
        </span>
        <button onClick={() => setZoom((z) => Math.min(2.8, z * 1.15))} className="btn-icon w-6 h-6" title="Zoom in">
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button onClick={handleFitView} className="btn-icon w-6 h-6" title="Fit to view">
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Status Footer Overlay */}
      <div
        className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md border font-mono-num text-[10.5px] z-20 flex items-center gap-2"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-muted)',
        }}
      >
        <span>t = {snap.timeSec.toFixed(3)}s</span>
        <span>·</span>
        <span>{snap.netlist.nodeCount} nodes</span>
        <span>·</span>
        <span>{components.length} parts</span>
        <span>·</span>
        <span>{wires.length} wires</span>
      </div>
    </div>
  )
}
