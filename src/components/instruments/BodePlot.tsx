import React, { useMemo } from 'react'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useLabStore } from '../../store/useLabStore'
import { runAcSweep } from '../../engines/spice/acAnalysis'
import { pinKey } from '../../engines/spice/netlist'
import type { OrchestratorSnapshot } from '../../engines/orchestrator'

interface BodePlotProps {
  snap: OrchestratorSnapshot
}

export const BodePlot: React.FC<BodePlotProps> = ({ snap }) => {
  const { components, scopeCh2Pin } = useLabStore()

  const targetNode = useMemo(() => {
    if (scopeCh2Pin) {
      const n = snap.netlist.pinToNode[pinKey(scopeCh2Pin.componentId, scopeCh2Pin.pinId)]
      if (n !== undefined && n > 0) return n
    }
    const firstNonGnd = Object.keys(snap.netlist.nodeNames)
      .map(Number)
      .find((n) => n > 0)
    return firstNonGnd ?? -1
  }, [scopeCh2Pin, snap.netlist])

  const data = useMemo(
    () => runAcSweep(components, snap.netlist, targetNode, 10, 100000, 50),
    [components, snap.netlist, targetNode],
  )

  if (data.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-4 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
        Load an AC/Filter lab (e.g. <strong>RC Low-Pass Filter</strong>, <strong>RLC Series Resonance</strong>, or <strong>LM741 Inverting Amp</strong>) to view its live Bode magnitude & phase plot.
      </div>
    )
  }

  const peak = data.reduce((best, p) => (p.magDb > best.magDb ? p : best), data[0])

  return (
    <div className="h-full flex flex-col p-2 overflow-hidden">
      <div className="flex items-center justify-between px-2 pb-1 text-[11px] font-mono-num">
        <span style={{ color: 'var(--text-muted)' }}>
          AC Sweep (10 Hz → 100 kHz) · Probe: <span style={{ color: 'var(--accent)' }}>{snap.netlist.nodeNames[targetNode] ?? '—'}</span>
        </span>
        <span style={{ color: 'var(--ok)' }}>
          Peak Gain: {peak.magDb.toFixed(1)} dB @ {peak.freqHz} Hz
        </span>
      </div>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <XAxis
              dataKey="freqHz"
              scale="log"
              domain={['auto', 'auto']}
              type="number"
              tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`)}
              tick={{ fontSize: 10, fill: '#6e7887' }}
            />
            <YAxis yAxisId="mag" tick={{ fontSize: 10, fill: '#22d3ee' }} width={40} unit="dB" />
            <YAxis yAxisId="ph" orientation="right" tick={{ fontSize: 10, fill: '#fb923c' }} width={36} unit="°" />
            <Tooltip contentStyle={{ backgroundColor: '#131820', borderColor: '#2a3340', fontSize: 11 }} />
            <Line yAxisId="mag" type="monotone" dataKey="magDb" name="Gain (dB)" stroke="#22d3ee" strokeWidth={2} dot={false} />
            <Line yAxisId="ph" type="monotone" dataKey="phaseDeg" name="Phase (°)" stroke="#fb923c" strokeWidth={1.6} strokeDasharray="4 3" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
