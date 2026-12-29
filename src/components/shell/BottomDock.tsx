import React, { useRef } from 'react'
import { Activity, AlertTriangle, CheckCircle2, Gauge, Terminal, TrendingUp, Waves, Wrench } from 'lucide-react'
import type { BottomDockTab } from '../../types'
import { useLabStore } from '../../store/useLabStore'
import { orchestrator, type OrchestratorSnapshot } from '../../engines/orchestrator'
import { Oscilloscope } from '../instruments/Oscilloscope'
import { Multimeter } from '../instruments/Multimeter'
import { SerialMonitor } from '../instruments/SerialMonitor'
import { LogicAnalyzer } from '../instruments/LogicAnalyzer'
import { BodePlot } from '../instruments/BodePlot'

interface BottomDockProps {
  snap: OrchestratorSnapshot
}

export const BottomDock: React.FC<BottomDockProps> = ({ snap }) => {
  const {
    bottomDockOpen,
    bottomDockHeight,
    setBottomDockHeight,
    bottomTab,
    setBottomTab,
    applyQuickFix,
  } = useLabStore()

  const resizingRef = useRef<{ startY: number; startH: number } | null>(null)

  if (!bottomDockOpen) return null

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault()
    resizingRef.current = { startY: e.clientY, startH: bottomDockHeight }
    const onMove = (ev: MouseEvent) => {
      if (!resizingRef.current) return
      const dy = resizingRef.current.startY - ev.clientY
      setBottomDockHeight(resizingRef.current.startH + dy)
    }
    const onUp = () => {
      resizingRef.current = null
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const errCount = snap.diagnostics.filter((d) => d.severity === 'error').length
  const warnCount = snap.diagnostics.filter((d) => d.severity === 'warning').length

  const tabs: { id: BottomDockTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'oscilloscope', label: 'Oscilloscope', icon: Activity },
    { id: 'multimeter', label: 'Multimeter', icon: Gauge },
    { id: 'bode', label: 'Bode Plot', icon: TrendingUp },
    { id: 'serial', label: 'Serial Monitor', icon: Terminal },
    { id: 'logic', label: 'Logic Analyzer', icon: Waves },
    { id: 'diagnostics', label: 'Diagnostics', icon: AlertTriangle, badge: errCount + warnCount },
  ]

  return (
    <section
      className="shrink-0 flex flex-col border-t select-none"
      style={{
        height: bottomDockHeight,
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Drag resize handle */}
      <div
        onMouseDown={startResize}
        className="h-1 w-full cursor-row-resize hover:bg-[var(--accent)] transition-colors"
        title="Drag to resize dock"
      />

      {/* Tabs bar */}
      <div
        className="h-8 shrink-0 flex items-center gap-1 px-2 border-b overflow-x-auto"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {tabs.map((t) => {
          const Icon = t.icon
          const active = bottomTab === t.id
          return (
            <button
              key={t.id}
              onClick={() => setBottomTab(t.id)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                color: active ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {t.badge !== undefined && t.badge > 0 && (
                <span
                  className="font-mono-num text-[10px] px-1 rounded"
                  style={{
                    backgroundColor: errCount > 0 ? 'var(--err-soft)' : 'var(--warn-soft)',
                    color: errCount > 0 ? 'var(--err)' : 'var(--warn)',
                  }}
                >
                  {t.badge}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {bottomTab === 'oscilloscope' && <Oscilloscope snap={snap} />}
        {bottomTab === 'multimeter' && <Multimeter snap={snap} />}
        {bottomTab === 'bode' && <BodePlot snap={snap} />}
        {bottomTab === 'serial' && <SerialMonitor snap={snap} />}
        {bottomTab === 'logic' && <LogicAnalyzer snap={snap} />}
        {bottomTab === 'diagnostics' && (
          <div className="h-full overflow-y-auto p-2.5 space-y-1.5">
            {snap.diagnostics.map((d) => {
              const Icon = d.severity === 'error' ? AlertTriangle : d.severity === 'warning' ? Wrench : CheckCircle2
              const color = d.severity === 'error' ? 'var(--err)' : d.severity === 'warning' ? 'var(--warn)' : 'var(--ok)'
              return (
                <div
                  key={d.id}
                  className="flex items-start justify-between gap-3 px-3 py-2 rounded-md border"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color }} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-[10px] px-1 rounded" style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
                          {d.code}
                        </span>
                        <span className="text-[12px] font-medium" style={{ color: 'var(--text-primary)' }}>
                          {d.title}
                        </span>
                      </div>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                        {d.detail}
                      </p>
                    </div>
                  </div>
                  {d.fixLabel && d.fixAction && (
                    <button
                      onClick={() => {
                        if (d.fixAction === 'reset_sim') {
                          orchestrator.reset()
                        } else {
                          applyQuickFix(d.fixAction as 'add_gnd' | 'add_led_resistor' | 'open_inspector', d.componentId)
                        }
                      }}
                      className="shrink-0 px-2.5 py-1 rounded border text-[11px] font-medium hover:bg-[var(--bg-hover)]"
                      style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                    >
                      {d.fixLabel}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
