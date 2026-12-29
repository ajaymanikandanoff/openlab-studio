import React from 'react'
import { ArrowLeft, Bot, Cpu, FileCode2, FlaskConical, LayoutGrid, Radio } from 'lucide-react'
import type { EngineTab } from '../../types'
import { useLabStore } from '../../store/useLabStore'

interface PhaseInfo {
  title: string
  phase: string
  summary: string
  stack: string
  features: string[]
  icon: React.ComponentType<{ className?: string }>
}

const PHASE_INFO: Record<Exclude<EngineTab, 'circuits'>, PhaseInfo> = {
  code: {
    title: 'Embedded Firmware Studio (Monaco + Blockly)',
    phase: 'Phase 3',
    summary:
      'Dual-mode C++/Python IDE synced with Google Blockly visual blocks and cycle-accurate avr8js ATmega328P execution wired directly into the live MNA circuit pins.',
    stack: '@monaco-editor/react · blockly · avr8js (MIT)',
    features: [
      'Visual Blockly blocks compiling live to Arduino C++ & MicroPython',
      'Monaco C++ editor with pinMode/digitalWrite/analogWrite/Serial/Wire APIs',
      'Cycle-accurate ATmega328P execution connected to Circuit Studio pins',
      'Interactive Logic Analyzer decoding digital pulses & PWM duty cycles',
    ],
    icon: FileCode2,
  },
  iot: {
    title: 'IoT Telemetry Hub (Virtual MQTT 3.1.1)',
    phase: 'Phase 4',
    summary:
      'In-browser MQTT pub/sub broker with topic wildcard matching (+/#) and a drag-and-drop dashboard featuring 12 live widgets with closed-loop relay control.',
    stack: 'In-browser MQTT broker · Optional mqtt.js (wss://) · Recharts',
    features: [
      'Live ESP32 + DHT22 JSON telemetry streaming',
      '12 widgets: Gauge, Line Chart, KPI, Toggle Relay, Slider, JSON Inspector',
      'Closed-loop command publishing back to simulated hardware pins',
      'Optional external broker toggle (Mosquitto / EMQX)',
    ],
    icon: Radio,
  },
  robotics: {
    title: '3D Mobile Robotics Simulator',
    phase: 'Phase 5',
    summary:
      '60 FPS WebGL 2.0 physics arenas powered by Three.js + Rapier3D with raycast IR line-sensor arrays, ultrasonic/LiDAR distance sensors, and tunable PID control.',
    stack: 'three · @react-three/fiber · @dimforge/rapier3d-compat',
    features: [
      'PID Line Follower track with live Kp / Ki / Kd sliders',
      'Autonomous Ultrasonic Maze & Obstacle Avoidance arena',
      'Warehouse AGV Digital Twin & Smart Home scenes',
      'Manual keyboard/joystick override + firmware control loop',
    ],
    icon: Bot,
  },
  arm: {
    title: '6-DOF Industrial Robotic Arm Studio',
    phase: 'Phase 5',
    summary:
      'Articulated 6-axis manipulator driven by editable Denavit-Hartenberg (DH) parameters with real-time Forward & Inverse Kinematics and waypoint trajectory playback.',
    stack: 'Three.js hierarchical frames · Damped least-squares Jacobian IK',
    features: [
      'Editable DH parameter table (a, α, d, θ, joint limits)',
      'Forward Kinematics (FK) sliders + 4×4 pose readout (XYZ/RPY)',
      'Inverse Kinematics (IK) target solver with singularity alerts',
      'Waypoint recorder & smooth pick-and-place trajectory player',
    ],
    icon: Cpu,
  },
  pcb: {
    title: 'PCB Layout Companion Studio',
    phase: 'Phase 6',
    summary:
      'Import your live schematic netlist onto a 2D PCB canvas with drag-and-drop footprints, airwire ratsnest, top/bottom copper routing, and basic DRC clearance checks.',
    stack: 'SVG/Canvas 2D router · KiCad/BOM/Gerber-like JSON export',
    features: [
      'Automatic netlist & footprint sync from Circuit Studio',
      'Board outline editor & airwire ratsnest overlay',
      'Top/Bottom copper trace routing & clearance DRC checks',
      'Export BOM CSV, KiCad netlist, and SVG layout snapshots',
    ],
    icon: LayoutGrid,
  },
  manuals: {
    title: 'Lab Manuals & Accreditation Workflows',
    phase: 'Phase 6',
    summary:
      '12 syllabus-aligned engineering lab manuals with Course Outcome (CO1–CO6) tags, rubric auto-grading checklists, and one-click PDF Lab Report generation.',
    stack: 'jspdf · IndexedDB audit log · Optional Supabase backend',
    features: [
      'Step-by-step derivations & wiring tables for all 12 templates',
      'Automated rubric validation against live SPICE node voltages',
      'One-click PDF lab report with schematic snapshot & code listing',
      'Offline-first with optional BYOK Ollama/Gemini AI Lab Mentor',
    ],
    icon: FlaskConical,
  },
}

export const PhasePreview: React.FC<{ tab: Exclude<EngineTab, 'circuits'> }> = ({ tab }) => {
  const setActiveEngine = useLabStore((s) => s.setActiveEngine)
  const info = PHASE_INFO[tab]
  const Icon = info.icon

  return (
    <div className="flex-1 flex items-center justify-center p-6 canvas-dots" style={{ backgroundSize: '20px 20px' }}>
      <div
        className="max-w-lg w-full rounded-xl border p-6 space-y-4"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight">{info.title}</h2>
              <div className="font-mono-num text-[11px] mt-0.5" style={{ color: 'var(--accent)' }}>
                {info.phase} · Ready to build next
              </div>
            </div>
          </div>
        </div>

        <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {info.summary}
        </p>

        <div className="space-y-1.5">
          {info.features.map((f) => (
            <div key={f} className="flex items-start gap-2 text-[12px]" style={{ color: 'var(--text-primary)' }}>
              <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: 'var(--ok)' }} />
              <span>{f}</span>
            </div>
          ))}
        </div>

        <div
          className="text-[11px] font-mono-num px-2.5 py-1.5 rounded border"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
        >
          Open-source stack: {info.stack}
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Phases 1 & 2 are live now in Circuit Studio.
          </span>
          <button
            onClick={() => setActiveEngine('circuits')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium"
            style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Circuits
          </button>
        </div>
      </div>
    </div>
  )
}
