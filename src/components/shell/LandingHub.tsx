import React from 'react'
import { Activity, Bot, Box, Cpu, FileCode2, FlaskConical, LayoutGrid, Radio, X } from 'lucide-react'
import type { EngineTab } from '../../types'
import { useLabStore } from '../../store/useLabStore'
import { COMPONENT_LIBRARY } from '../../data/componentLibrary'
import { EXPERIMENT_TEMPLATES } from '../../data/experimentTemplates'

interface LandingHubProps {
  onClose: () => void
}

const MODULES: { id: EngineTab; title: string; subtitle: string; icon: React.ComponentType<{ className?: string }>; accent: string }[] = [
  { id: 'circuits', title: 'Circuit Studio + 3D Bench', subtitle: 'SPICE MNA, Schematic, Breadboard & 3D Orbit Bench', icon: Activity, accent: '#06b6d4' },
  { id: 'code', title: 'Code & Blocks IDE', subtitle: 'Google Blockly ↔ Monaco C++/Python + avr8js', icon: FileCode2, accent: '#10b981' },
  { id: 'iot', title: 'IoT Telemetry Hub', subtitle: 'Virtual MQTT 3.1.1 broker & 12 live widgets', icon: Radio, accent: '#3b82f6' },
  { id: 'robotics', title: '3D Robotics Simulator', subtitle: 'PID Line Follower, Maze, Warehouse AGV, Smart Home', icon: Bot, accent: '#f59e0b' },
  { id: 'arm', title: '6-DOF Industrial Arm', subtitle: 'DH Forward Kinematics, Jacobian IK & Waypoints', icon: Cpu, accent: '#ec4899' },
  { id: 'pcb', title: 'PCB Layout Studio', subtitle: 'Footprints, ratsnest, F.Cu/B.Cu auto-router & DRC', icon: LayoutGrid, accent: '#8b5cf6' },
  { id: 'manuals', title: 'Lab Manuals & PDF', subtitle: `${EXPERIMENT_TEMPLATES.length} OBE experiments, rubric check & jsPDF export`, icon: FlaskConical, accent: '#14b8a6' },
]

export const LandingHub: React.FC<LandingHubProps> = ({ onClose }) => {
  const { setActiveEngine, setCircuitView } = useLabStore()

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 12, 18, 0.78)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-2xl border p-6 space-y-5 max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-float)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Box className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight">JaX Studio</h2>
              <p className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                Wire it. Code it. Watch it work. — Free & open-source unified digital engineering lab.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="btn-icon w-8 h-8" title="Close hub">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            [String(COMPONENT_LIBRARY.length), 'Virtual Components'],
            ['7', 'Integrated Engines'],
            [String(EXPERIMENT_TEMPLATES.length), 'Verified Lab Manuals'],
            ['₹0', 'Hardware Burn Risk'],
          ].map(([num, label]) => (
            <div
              key={label}
              className="p-3 rounded-lg border text-center"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="font-mono-num text-xl font-bold" style={{ color: 'var(--accent)' }}>{num}</div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Engine Launcher Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {MODULES.map((m) => {
            const Icon = m.icon
            return (
              <button
                key={m.id}
                onClick={() => {
                  setActiveEngine(m.id)
                  if (m.id === 'circuits') setCircuitView('bench3d')
                  onClose()
                }}
                className="text-left p-3.5 rounded-xl border hover:bg-[var(--bg-hover)] transition-colors space-y-1.5"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2">
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${m.accent}22`, color: m.accent }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {m.title}
                  </span>
                </div>
                <p className="text-[11.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                  {m.subtitle}
                </p>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
