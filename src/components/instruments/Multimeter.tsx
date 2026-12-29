import React, { useMemo } from 'react'
import { useLabStore } from '../../store/useLabStore'
import { formatEng, getComponentDef } from '../../data/componentLibrary'
import { pinKey } from '../../engines/spice/netlist'
import type { OrchestratorSnapshot } from '../../engines/orchestrator'

interface MultimeterProps {
  snap: OrchestratorSnapshot
}

export const Multimeter: React.FC<MultimeterProps> = ({ snap }) => {
  const {
    components,
    multimeterPos,
    multimeterNeg,
    multimeterMode,
    setMultimeterPos,
    setMultimeterNeg,
    setMultimeterMode,
  } = useLabStore()

  const pinOptions = useMemo(() => {
    const out: { value: string; label: string }[] = []
    for (const c of components) {
      const def = getComponentDef(c.kind)
      for (const p of def.pins) {
        out.push({ value: `${c.id}::${p.id}`, label: `${c.label}.${p.label}` })
      }
    }
    return out
  }, [components])

  const posNode = multimeterPos
    ? snap.netlist.pinToNode[pinKey(multimeterPos.componentId, multimeterPos.pinId)]
    : undefined
  const negNode = multimeterNeg
    ? snap.netlist.pinToNode[pinKey(multimeterNeg.componentId, multimeterNeg.pinId)]
    : undefined

  const vPos = posNode !== undefined ? (snap.sim.nodeVoltages[posNode] ?? 0) : 0
  const vNeg = negNode !== undefined ? (snap.sim.nodeVoltages[negNode] ?? 0) : 0
  const vDiff = vPos - vNeg

  // Compute display string from real solved voltages & branch currents
  let display = '0.000'
  let unit = 'V DC'
  if (multimeterMode === 'DCV') {
    display = vDiff.toFixed(3)
    unit = 'V DC'
  } else if (multimeterMode === 'ACV') {
    const rms = Math.abs(vDiff) * 0.7071
    display = rms.toFixed(3)
    unit = 'V RMS'
  } else if (multimeterMode === 'CURR') {
    const cid = multimeterPos?.componentId
    const tel = cid ? snap.sim.componentTelemetry[cid] : undefined
    display = tel ? tel.currentMa.toFixed(2) : '0.00'
    unit = 'mA'
  } else if (multimeterMode === 'RES') {
    const cid = multimeterPos?.componentId
    const comp = cid ? components.find((c) => c.id === cid) : undefined
    if (comp?.kind === 'resistor') {
      display = formatEng(Number(comp.props.resistance ?? 0), '')
      unit = 'Ω'
    } else if (comp?.kind === 'potentiometer') {
      display = formatEng(Number(comp.props.totalR ?? 10000), '')
      unit = 'Ω'
    } else {
      display = 'OL'
      unit = 'Ω'
    }
  }

  return (
    <div className="h-full flex items-center justify-center gap-6 px-6 overflow-auto">
      {/* Digital Meter Readout */}
      <div
        className="px-6 py-4 rounded-xl border min-w-[260px]"
        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between text-[10px] uppercase tracking-wider mb-1" style={{ color: 'var(--text-muted)' }}>
          <span>OpenLab DMM · True RMS</span>
          <span className="font-mono-num" style={{ color: 'var(--ok)' }}>AUTO</span>
        </div>
        <div className="flex items-baseline justify-end gap-2">
          <span className="font-mono-num text-4xl font-semibold tracking-tight" style={{ color: 'var(--accent)' }}>
            {display}
          </span>
          <span className="font-mono-num text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            {unit}
          </span>
        </div>
        <div className="mt-2 pt-2 border-t flex justify-between text-[10.5px] font-mono-num" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
          <span>COM: {negNode !== undefined ? snap.netlist.nodeNames[negNode] : 'NC'}</span>
          <span>V+ : {posNode !== undefined ? snap.netlist.nodeNames[posNode] : 'NC'}</span>
        </div>
      </div>

      {/* Mode & Probe Controls */}
      <div className="space-y-2.5 w-64">
        <div className="grid grid-cols-4 gap-1">
          {(['DCV', 'ACV', 'CURR', 'RES'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMultimeterMode(m)}
              className="py-1.5 rounded border text-[11px] font-mono-num font-medium transition-colors"
              style={{
                borderColor: multimeterMode === m ? 'var(--accent)' : 'var(--border)',
                backgroundColor: multimeterMode === m ? 'var(--accent-soft)' : 'var(--bg-input)',
                color: multimeterMode === m ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {m === 'DCV' ? 'V⎓' : m === 'ACV' ? 'V~' : m === 'CURR' ? 'mA' : 'Ω'}
            </button>
          ))}
        </div>

        <div className="space-y-1">
          <label className="text-[10.5px] font-medium" style={{ color: 'var(--err)' }}>Red Probe (+)</label>
          <select
            value={multimeterPos ? `${multimeterPos.componentId}::${multimeterPos.pinId}` : ''}
            onChange={(e) => {
              const [componentId, pinId] = e.target.value.split('::')
              setMultimeterPos(componentId && pinId ? { componentId, pinId } : null)
            }}
            className="w-full px-2 py-1 rounded border font-mono-num text-[11.5px]"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <option value="">— Select pin —</option>
            {pinOptions.map((o) => (
              <option key={`p${o.value}`} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[10.5px] font-medium" style={{ color: 'var(--text-muted)' }}>Black Probe (COM −)</label>
          <select
            value={multimeterNeg ? `${multimeterNeg.componentId}::${multimeterNeg.pinId}` : ''}
            onChange={(e) => {
              const [componentId, pinId] = e.target.value.split('::')
              setMultimeterNeg(componentId && pinId ? { componentId, pinId } : null)
            }}
            className="w-full px-2 py-1 rounded border font-mono-num text-[11.5px]"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <option value="">— Select pin —</option>
            {pinOptions.map((o) => (
              <option key={`n${o.value}`} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  )
}
