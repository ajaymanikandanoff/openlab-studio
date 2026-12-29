import React, { useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, Layers, Route } from 'lucide-react'
import { useLabStore } from '../../store/useLabStore'
import type { OrchestratorSnapshot } from '../../engines/orchestrator'
import {
  autoRoutePcbTraces,
  generatePcbFootprints,
  runPcbDrc,
  type PcbFootprint,
  type PcbTrace,
} from '../../engines/pcb/pcbLayout'
import { triggerDownload } from '../../engines/spice/exports'

interface PcbCanvasProps {
  snap: OrchestratorSnapshot
}

const BOARD_W = 680
const BOARD_H = 420

export const PcbCanvas: React.FC<PcbCanvasProps> = ({ snap }) => {
  const { components, projectName } = useLabStore()
  const [footprints, setFootprints] = useState<PcbFootprint[]>(() =>
    generatePcbFootprints(components, snap.netlist),
  )
  const [traces, setTraces] = useState<PcbTrace[]>([])
  const [showTop, setShowTop] = useState(true)
  const [showBottom, setShowBottom] = useState(true)
  const [showRatsnest, setShowRatsnest] = useState(true)
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const drc = useMemo(() => runPcbDrc(footprints, traces, BOARD_W, BOARD_H), [footprints, traces])

  // Build airwire ratsnest pairs
  const airwires = useMemo(() => {
    const byNet = new Map<number, { x: number; y: number }[]>()
    for (const fp of footprints) {
      for (const pad of fp.pads) {
        if (pad.net < 0) continue
        const list = byNet.get(pad.net) ?? []
        list.push({ x: fp.x + pad.dx, y: fp.y + pad.dy })
        byNet.set(pad.net, list)
      }
    }
    const segs: { x1: number; y1: number; x2: number; y2: number }[] = []
    for (const pts of byNet.values()) {
      for (let i = 0; i < pts.length - 1; i++) {
        segs.push({ x1: pts[i].x, y1: pts[i].y, x2: pts[i + 1].x, y2: pts[i + 1].y })
      }
    }
    return segs
  }, [footprints])

  const handleSyncNetlist = () => {
    const nextFp = generatePcbFootprints(components, snap.netlist)
    setFootprints(nextFp)
    setTraces([])
  }

  const handleAutoRoute = () => {
    setTraces(autoRoutePcbTraces(footprints))
  }

  const handleExportSvg = () => {
    const svgEl = svgRef.current
    if (!svgEl) return
    const serializer = new XMLSerializer()
    triggerDownload(`${projectName.toLowerCase().replace(/\s+/g, '-')}-pcb.svg`, serializer.serializeToString(svgEl), 'image/svg+xml')
  }

  const handleExportGerberJson = () => {
    const payload = JSON.stringify({ board: { widthMm: BOARD_W / 5, heightMm: BOARD_H / 5 }, footprints, traces }, null, 2)
    triggerDownload(`${projectName.toLowerCase().replace(/\s+/g, '-')}-pcb.json`, payload, 'application/json')
  }

  const onMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragRef.current || !svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    const scaleX = BOARD_W / rect.width
    const scaleY = BOARD_H / rect.height
    const x = Math.round(((e.clientX - rect.left) * scaleX - dragRef.current.dx) / 5) * 5
    const y = Math.round(((e.clientY - rect.top) * scaleY - dragRef.current.dy) / 5) * 5
    const id = dragRef.current.id
    setFootprints((prev) => prev.map((fp) => (fp.compId === id ? { ...fp, x, y } : fp)))
    if (traces.length > 0) {
      setTraces([]) // invalidate old traces when footprints move
    }
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div
        className="h-10 shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 border-b text-[11.5px]"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <button
            onClick={handleSyncNetlist}
            className="px-2.5 py-1 rounded border font-medium hover:bg-[var(--bg-hover)]"
            style={{ borderColor: 'var(--border)' }}
          >
            Sync Netlist
          </button>
          <button
            onClick={handleAutoRoute}
            className="flex items-center gap-1 px-2.5 py-1 rounded font-medium"
            style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
          >
            <Route className="w-3.5 h-3.5" /> Auto-Route Traces
          </button>
          <div className="flex items-center gap-1.5 ml-2 pl-2 border-l" style={{ borderColor: 'var(--border-subtle)' }}>
            <Layers className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
            <label className="flex items-center gap-1 text-[11px]" style={{ color: '#ef4444' }}>
              <input type="checkbox" checked={showTop} onChange={(e) => setShowTop(e.target.checked)} /> F.Cu
            </label>
            <label className="flex items-center gap-1 text-[11px]" style={{ color: '#3b82f6' }}>
              <input type="checkbox" checked={showBottom} onChange={(e) => setShowBottom(e.target.checked)} /> B.Cu
            </label>
            <label className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <input type="checkbox" checked={showRatsnest} onChange={(e) => setShowRatsnest(e.target.checked)} /> Ratsnest
            </label>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={handleExportSvg} className="flex items-center gap-1 px-2 py-1 rounded border text-[11px]" style={{ borderColor: 'var(--border)' }}>
            <Download className="w-3 h-3" /> SVG
          </button>
          <button onClick={handleExportGerberJson} className="flex items-center gap-1 px-2 py-1 rounded border text-[11px]" style={{ borderColor: 'var(--border)' }}>
            <Download className="w-3 h-3" /> Layout JSON
          </button>
        </div>
      </div>

      {/* Canvas + DRC Rail */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        <div className="flex-1 flex items-center justify-center p-4 overflow-auto canvas-dots" style={{ backgroundSize: '20px 20px' }}>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
            className="w-full max-w-4xl rounded-lg shadow-lg border"
            style={{ backgroundColor: '#0b2219', borderColor: '#264d3b' }}
            onMouseMove={onMouseMove}
            onMouseUp={() => { dragRef.current = null }}
            onMouseLeave={() => { dragRef.current = null }}
          >
            {/* Board edge outline (Edge.Cuts) */}
            <rect x={10} y={10} width={BOARD_W - 20} height={BOARD_H - 20} rx={6} fill="#0d2b1f" stroke="#eab308" strokeWidth={1.5} />

            {/* Copper Traces */}
            {traces.map((tr) => {
              if (tr.layer === 'F.Cu' && !showTop) return null
              if (tr.layer === 'B.Cu' && !showBottom) return null
              const d = tr.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')
              return (
                <path
                  key={tr.id}
                  d={d}
                  fill="none"
                  stroke={tr.layer === 'F.Cu' ? '#ef4444' : '#3b82f6'}
                  strokeWidth={tr.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={0.88}
                />
              )
            })}

            {/* Airwire Ratsnest */}
            {showRatsnest &&
              traces.length === 0 &&
              airwires.map((s, i) => (
                <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="#94a3b8" strokeWidth={1} strokeDasharray="3 3" opacity={0.65} />
              ))}

            {/* Draggable Footprints */}
            {footprints.map((fp) => (
              <g
                key={fp.compId}
                transform={`translate(${fp.x}, ${fp.y})`}
                className="cursor-move"
                onMouseDown={(e) => {
                  const rect = svgRef.current?.getBoundingClientRect()
                  if (!rect) return
                  const sx = BOARD_W / rect.width
                  const sy = BOARD_H / rect.height
                  dragRef.current = {
                    id: fp.compId,
                    dx: (e.clientX - rect.left) * sx - fp.x,
                    dy: (e.clientY - rect.top) * sy - fp.y,
                  }
                }}
              >
                <rect
                  x={-fp.w / 2}
                  y={-fp.h / 2}
                  width={fp.w}
                  height={fp.h}
                  rx={3}
                  fill="#0a1f16"
                  stroke="#e2e8f0"
                  strokeWidth={1.2}
                />
                <text y={-2} textAnchor="middle" fontSize={10} fontWeight={700} fontFamily="var(--font-mono)" fill="#f8fafc">
                  {fp.label}
                </text>
                <text y={10} textAnchor="middle" fontSize={7.5} fontFamily="var(--font-mono)" fill="#94a3b8">
                  {fp.footprint}
                </text>
                {fp.pads.map((pad) => (
                  <g key={pad.pinId}>
                    <circle cx={pad.dx} cy={pad.dy} r={4.2} fill="#eab308" stroke="#0b2219" strokeWidth={1} />
                    <circle cx={pad.dx} cy={pad.dy} r={1.8} fill="#0b2219" />
                  </g>
                ))}
              </g>
            ))}
          </svg>
        </div>

        {/* DRC Panel */}
        <aside
          className="w-64 shrink-0 border-l p-3 space-y-2.5 overflow-y-auto"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
        >
          <div className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Design Rule Check (DRC)
          </div>
          <div className="font-mono-num text-[11px] space-y-1 p-2 rounded border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
            <div>Board: {(BOARD_W / 5).toFixed(0)} × {(BOARD_H / 5).toFixed(0)} mm</div>
            <div>Footprints: {footprints.length}</div>
            <div>Copper Traces: {traces.length}</div>
          </div>
          {drc.length === 0 ? (
            <div className="p-2.5 rounded border flex items-start gap-2 text-[11.5px]" style={{ borderColor: 'var(--ok)', backgroundColor: 'var(--ok-soft)', color: 'var(--ok)' }}>
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>0 DRC violations — board passes clearance & routing checks!</span>
            </div>
          ) : (
            drc.map((v) => (
              <div
                key={v.id}
                className="p-2 rounded border flex items-start gap-2 text-[11px]"
                style={{
                  borderColor: v.severity === 'error' ? 'var(--err)' : 'var(--warn)',
                  backgroundColor: v.severity === 'error' ? 'var(--err-soft)' : 'var(--warn-soft)',
                  color: v.severity === 'error' ? 'var(--err)' : 'var(--warn)',
                }}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{v.message}</span>
              </div>
            ))
          )}
        </aside>
      </div>
    </div>
  )
}
