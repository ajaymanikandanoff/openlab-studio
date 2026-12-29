import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { useLabStore } from '../../store/useLabStore'
import { getComponentDef } from '../../data/componentLibrary'
import type { ScopeSample, WireEndpoint } from '../../types'
import type { OrchestratorSnapshot } from '../../engines/orchestrator'

interface OscilloscopeProps {
  snap: OrchestratorSnapshot
}

function epToValue(ep: WireEndpoint | null): string {
  return ep ? `${ep.componentId}::${ep.pinId}` : ''
}

function valueToEp(val: string): WireEndpoint | null {
  if (!val) return null
  const [componentId, pinId] = val.split('::')
  if (!componentId || !pinId) return null
  return { componentId, pinId }
}

export const Oscilloscope: React.FC<OscilloscopeProps> = ({ snap }) => {
  const {
    components,
    scopeCh1Pin,
    scopeCh2Pin,
    scopeTimebaseMs,
    scopeVoltsDiv,
    scopeFrozen,
    setScopeCh1Pin,
    setScopeCh2Pin,
    setScopeTimebaseMs,
    setScopeVoltsDiv,
    setScopeFrozen,
    theme,
  } = useLabStore()

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [frozenSamples, setFrozenSamples] = useState<ScopeSample[]>([])
  const samples = scopeFrozen ? frozenSamples : snap.scopeSamples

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

  const stats = useMemo(() => {
    if (samples.length < 2) {
      return { ch1Min: 0, ch1Max: 0, ch1Rms: 0, ch2Min: 0, ch2Max: 0, ch2Rms: 0 }
    }
    let ch1Min = Infinity,
      ch1Max = -Infinity,
      ch1Sq = 0
    let ch2Min = Infinity,
      ch2Max = -Infinity,
      ch2Sq = 0
    for (const s of samples) {
      ch1Min = Math.min(ch1Min, s.ch1)
      ch1Max = Math.max(ch1Max, s.ch1)
      ch1Sq += s.ch1 * s.ch1
      ch2Min = Math.min(ch2Min, s.ch2)
      ch2Max = Math.max(ch2Max, s.ch2)
      ch2Sq += s.ch2 * s.ch2
    }
    return {
      ch1Min,
      ch1Max,
      ch1Rms: Math.sqrt(ch1Sq / samples.length),
      ch2Min,
      ch2Max,
      ch2Rms: Math.sqrt(ch2Sq / samples.length),
    }
  }, [samples])

  // Draw real oscilloscope waveforms onto high-DPI Canvas
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const parent = canvas.parentElement
    if (!parent) return
    const w = Math.max(200, parent.clientWidth)
    const h = Math.max(100, parent.clientHeight)
    const dpr = window.devicePixelRatio || 1
    canvas.width = w * dpr
    canvas.height = h * dpr
    canvas.style.width = `${w}px`
    canvas.style.height = `${h}px`

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.scale(dpr, dpr)

    // Background
    const dark = theme === 'dark'
    ctx.fillStyle = dark ? '#0b0f14' : '#f8fafc'
    ctx.fillRect(0, 0, w, h)

    // Graticule grid (10×8 divisions)
    ctx.strokeStyle = dark ? '#1c2430' : '#dce4ee'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let i = 1; i < 10; i++) {
      const gx = (w / 10) * i
      ctx.moveTo(gx, 0)
      ctx.lineTo(gx, h)
    }
    for (let j = 1; j < 8; j++) {
      const gy = (h / 8) * j
      ctx.moveTo(0, gy)
      ctx.lineTo(w, gy)
    }
    ctx.stroke()

    // Zero center line
    const cy = h / 2
    ctx.strokeStyle = dark ? '#2d3a4b' : '#94a3b8'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(0, cy)
    ctx.lineTo(w, cy)
    ctx.stroke()

    if (samples.length < 2) {
      ctx.fillStyle = dark ? '#64748b' : '#475569'
      ctx.font = '11px "JetBrains Mono", monospace'
      ctx.fillText('Awaiting simulation samples…', 14, 24)
      return
    }

    const totalWindowSec = (scopeTimebaseMs / 1000) * 10
    const tEnd = samples[samples.length - 1].t
    const tStart = tEnd - totalWindowSec
    const pxPerVolt = h / 8 / Math.max(0.1, scopeVoltsDiv)

    const plotChannel = (key: 'ch1' | 'ch2', color: string) => {
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      ctx.beginPath()
      let started = false
      for (const s of samples) {
        if (s.t < tStart - totalWindowSec * 0.05) continue
        const x = ((s.t - tStart) / totalWindowSec) * w
        const y = cy - s[key] * pxPerVolt
        if (!started) {
          ctx.moveTo(x, y)
          started = true
        } else {
          ctx.lineTo(x, y)
        }
      }
      ctx.stroke()
    }

    plotChannel('ch1', dark ? '#22d3ee' : '#0891b2')
    plotChannel('ch2', dark ? '#fb923c' : '#ea580c')

    // Subtle corner scale label
    ctx.fillStyle = dark ? '#6e7887' : '#64748b'
    ctx.font = '10px "JetBrains Mono", monospace'
    ctx.fillText(`${scopeVoltsDiv}V/div · ${scopeTimebaseMs}ms/div`, 8, h - 8)
  }, [samples, scopeTimebaseMs, scopeVoltsDiv, theme])

  return (
    <div className="flex h-full overflow-hidden">
      {/* Scope screen */}
      <div className="flex-1 relative overflow-hidden">
        <canvas ref={canvasRef} className="block w-full h-full" />
      </div>

      {/* Scope controls rail */}
      <div
        className="w-60 shrink-0 border-l p-2.5 flex flex-col gap-2 overflow-y-auto text-[11px]"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between">
          <span className="font-semibold uppercase tracking-wider text-[10px]" style={{ color: 'var(--text-muted)' }}>
            Dual-Channel Scope
          </span>
          <button
            onClick={() => {
              if (!scopeFrozen) {
                setFrozenSamples([...snap.scopeSamples])
              }
              setScopeFrozen(!scopeFrozen)
            }}
            className="flex items-center gap-1 px-2 py-0.5 rounded border font-medium"
            style={{
              borderColor: scopeFrozen ? 'var(--warn)' : 'var(--border)',
              color: scopeFrozen ? 'var(--warn)' : 'var(--text-secondary)',
              backgroundColor: scopeFrozen ? 'var(--warn-soft)' : 'transparent',
            }}
          >
            {scopeFrozen ? <Play className="w-2.5 h-2.5" /> : <Pause className="w-2.5 h-2.5" />}
            {scopeFrozen ? 'Hold' : 'Live'}
          </button>
        </div>

        {/* CH1 */}
        <div className="space-y-0.5">
          <div className="flex items-center justify-between">
            <span className="font-mono-num font-semibold" style={{ color: 'var(--ch1)' }}>CH1</span>
            <span className="font-mono-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
              Vpp {(stats.ch1Max - stats.ch1Min).toFixed(2)}V · RMS {stats.ch1Rms.toFixed(2)}V
            </span>
          </div>
          <select
            value={epToValue(scopeCh1Pin)}
            onChange={(e) => setScopeCh1Pin(valueToEp(e.target.value))}
            className="w-full px-1.5 py-1 rounded border font-mono-num text-[11px]"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <option value="">— Unconnected —</option>
            {pinOptions.map((o) => (
              <option key={`1${o.value}`} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>

        {/* CH2 */}
        <div className="space-y-0.5">
          <div className="flex items-center justify-between">
            <span className="font-mono-num font-semibold" style={{ color: 'var(--ch2)' }}>CH2</span>
            <span className="font-mono-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
              Vpp {(stats.ch2Max - stats.ch2Min).toFixed(2)}V · RMS {stats.ch2Rms.toFixed(2)}V
            </span>
          </div>
          <select
            value={epToValue(scopeCh2Pin)}
            onChange={(e) => setScopeCh2Pin(valueToEp(e.target.value))}
            className="w-full px-1.5 py-1 rounded border font-mono-num text-[11px]"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <option value="">— Unconnected —</option>
            {pinOptions.map((o) => (
              <option key={`2${o.value}`} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <label className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Timebase</label>
            <select
              value={scopeTimebaseMs}
              onChange={(e) => setScopeTimebaseMs(Number(e.target.value))}
              className="w-full px-1 py-1 rounded border font-mono-num text-[11px]"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            >
              <option value={0.5}>0.5 ms</option>
              <option value={1}>1 ms</option>
              <option value={2}>2 ms</option>
              <option value={5}>5 ms</option>
              <option value={10}>10 ms</option>
              <option value={25}>25 ms</option>
              <option value={50}>50 ms</option>
              <option value={100}>100 ms</option>
              <option value={250}>250 ms</option>
              <option value={500}>500 ms</option>
            </select>
          </div>
          <div>
            <label className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Volts/div</label>
            <select
              value={scopeVoltsDiv}
              onChange={(e) => setScopeVoltsDiv(Number(e.target.value))}
              className="w-full px-1 py-1 rounded border font-mono-num text-[11px]"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            >
              <option value={0.5}>0.5 V</option>
              <option value={1}>1 V</option>
              <option value={2}>2 V</option>
              <option value={5}>5 V</option>
              <option value={10}>10 V</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  )
}
