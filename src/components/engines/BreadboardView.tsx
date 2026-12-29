import React from 'react'
import { Box, Cpu, Waypoints } from 'lucide-react'
import { useLabStore } from '../../store/useLabStore'
import { formatEng } from '../../data/componentLibrary'
import { resistorColorBands } from './CircuitSymbols'
import type { OrchestratorSnapshot } from '../../engines/orchestrator'

interface BreadboardViewProps {
  snap: OrchestratorSnapshot
}

/**
 * Synchronized interactive 830-point solderless breadboard representation of the active netlist.
 * Mirrors real solved LED currents, resistor color bands, Arduino Uno state, and HC-SR04 distance.
 */
export const BreadboardView: React.FC<BreadboardViewProps> = ({ snap }) => {
  const { components, circuitView, setCircuitView, selectComponent, selectedComponentId, updateComponentProp } =
    useLabStore()

  const uno = components.find((c) => c.kind.startsWith('arduino') || c.kind === 'esp32' || c.kind === 'microbit')
  const led = components.find((c) => c.kind === 'led')
  const resistor = components.find((c) => c.kind === 'resistor')
  const hcsr04 = components.find((c) => c.kind === 'hcsr04')

  const ledTel = led ? snap.sim.componentTelemetry[led.id] : undefined
  const ledBright = ledTel?.brightness ?? 0
  const ledColor = String(led?.props.color ?? '#ef4444')
  const d13Hi = uno
    ? (snap.sim.componentTelemetry[uno.id]?.pinVoltages?.D13 ??
        snap.sim.componentTelemetry[uno.id]?.pinVoltages?.GPIO2 ??
        0) > 2.5
    : false
  const bands = resistorColorBands(Number(resistor?.props.resistance ?? 220))

  // Breadboard hole columns
  const cols = Array.from({ length: 28 }, (_, i) => i)
  const topRows = [0, 1, 2, 3, 4]
  const botRows = [0, 1, 2, 3, 4]

  return (
    <div className="relative flex-1 flex flex-col items-center justify-center p-4 overflow-auto canvas-dots" style={{ backgroundSize: '20px 20px' }}>
      {/* Floating View Switcher */}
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

      {/* Synchronized SVG Breadboard Bench */}
      <svg viewBox="0 0 880 390" className="w-full max-w-4xl select-none drop-shadow-md">
        {/* Workbench mat */}
        <rect x={8} y={8} width={864} height={374} rx={14} fill="var(--bg-panel)" stroke="var(--border)" strokeWidth={1.5} />

        {/* MCU Board (left side) */}
        <g
          transform="translate(46, 75)"
          onClick={() => uno && selectComponent(uno.id)}
          className="cursor-pointer"
        >
          <rect
            x={0}
            y={0}
            width={195}
            height={240}
            rx={10}
            fill={uno ? '#0d4a5a' : '#1e293b'}
            stroke={selectedComponentId === uno?.id ? 'var(--accent)' : '#38bdf866'}
            strokeWidth={selectedComponentId === uno?.id ? 2.5 : 1.5}
          />
          <rect x={28} y={-8} width={44} height={24} rx={3} fill="#94a3b8" />
          <rect x={125} y={-6} width={38} height={20} rx={3} fill="#1f2937" />
          <rect x={30} y={96} width={110} height={36} rx={3} fill="#111827" stroke="#334155" />
          <text x={85} y={118} textAnchor="middle" fontSize={10} fontFamily="var(--font-mono)" fill="#94a3b8">
            ATmega328P
          </text>
          <text x={15} y={56} fontSize={13} fontWeight={700} fontFamily="var(--font-mono)" fill="#e2e8f0">
            {uno ? uno.label : 'NO MCU'}
          </text>
          <text x={15} y={72} fontSize={9.5} fontFamily="var(--font-mono)" fill="#7dd3fc">
            {d13Hi ? 'D13: HIGH (5.00V)' : 'D13: LOW (0.00V)'}
          </text>
          {/* Built-in L LED */}
          <circle cx={162} cy={62} r={5} fill={d13Hi ? '#f59e0b' : '#334155'} />
          <text x={162} y={76} textAnchor="middle" fontSize={8} fontFamily="var(--font-mono)" fill="#cbd5e1">L</text>
          {/* Digital header pins */}
          {Array.from({ length: 10 }, (_, i) => (
            <rect key={i} x={176} y={90 + i * 13} width={10} height={8} rx={1} fill="#111827" stroke="#475569" strokeWidth={0.8} />
          ))}
          <text x={170} y={102} textAnchor="end" fontSize={8} fontFamily="var(--font-mono)" fill="#cbd5e1">D13</text>
          <text x={170} y={128} textAnchor="end" fontSize={8} fontFamily="var(--font-mono)" fill="#cbd5e1">D10</text>
          <text x={170} y={141} textAnchor="end" fontSize={8} fontFamily="var(--font-mono)" fill="#cbd5e1">D9</text>
          <text x={15} y={222} fontSize={8.5} fontFamily="var(--font-mono)" fill="#94a3b8">5V · GND · A0–A5</text>
        </g>

        {/* 830-Point Solderless Breadboard */}
        <g transform="translate(310, 88)">
          <rect x={0} y={0} width={515} height={218} rx={8} fill="#eceae3" stroke="#cbd5e1" strokeWidth={1.5} />
          {/* Power rail stripes */}
          <line x1={18} y1={14} x2={497} y2={14} stroke="#ef4444" strokeWidth={1.8} />
          <line x1={18} y1={34} x2={497} y2={34} stroke="#2563eb" strokeWidth={1.8} />
          <line x1={18} y1={184} x2={497} y2={184} stroke="#ef4444" strokeWidth={1.8} />
          <line x1={18} y1={204} x2={497} y2={204} stroke="#2563eb" strokeWidth={1.8} />
          {/* Center trench */}
          <rect x={0} y={103} width={515} height={12} fill="#dcd9d0" />

          {/* Tie-point holes */}
          {cols.map((c) => {
            const hx = 28 + c * 17
            return (
              <g key={c}>
                {/* Power rails */}
                <rect x={hx - 2.5} y={20} width={5} height={5} rx={0.8} fill="#334155" />
                <rect x={hx - 2.5} y={190} width={5} height={5} rx={0.8} fill="#334155" />
                {/* Rows a-e */}
                {topRows.map((r) => (
                  <rect key={`t${r}`} x={hx - 2.5} y={48 + r * 10} width={5} height={5} rx={0.8} fill="#262626" />
                ))}
                {/* Rows f-j */}
                {botRows.map((r) => (
                  <rect key={`b${r}`} x={hx - 2.5} y={124 + r * 10} width={5} height={5} rx={0.8} fill="#262626" />
                ))}
              </g>
            )
          })}

          {/* Axial Resistor plugged into breadboard */}
          {resistor && (
            <g
              transform="translate(113, 62)"
              onClick={() => selectComponent(resistor.id)}
              className="cursor-pointer"
            >
              <line x1={0} y1={10} x2={85} y2={10} stroke="#94a3b8" strokeWidth={2.5} />
              <rect x={16} y={2} width={52} height={16} rx={5} fill="#d6b48a" stroke="#a68052" />
              {bands.map((b, i) => (
                <rect key={i} x={24 + i * 10} y={2.5} width={4.5} height={15} fill={b} />
              ))}
              <rect x={6} y={-20} width={72} height={14} rx={3} fill="#eceae3" stroke="#cbd5e1" strokeWidth={0.8} />
              <text x={42} y={-10} textAnchor="middle" fontSize={8.5} fontWeight={600} fontFamily="var(--font-mono)" fill="#1e293b">
                {resistor.label} ({formatEng(Number(resistor.props.resistance ?? 220), 'Ω')})
              </text>
            </g>
          )}

          {/* 5mm LED plugged into breadboard */}
          {led && (
            <g
              transform="translate(232, 60)"
              onClick={() => selectComponent(led.id)}
              className="cursor-pointer"
            >
              {ledBright > 0.05 && (
                <circle cx={12} cy={-4} r={22 + ledBright * 10} fill={ledColor} opacity={0.18 + ledBright * 0.4} />
              )}
              <line x1={4} y1={12} x2={4} y2={24} stroke="#94a3b8" strokeWidth={2} />
              <line x1={20} y1={12} x2={20} y2={24} stroke="#94a3b8" strokeWidth={2} />
              <path
                d="M0 12 L0 -6 A12 12 0 0 1 24 -6 L24 12 Z"
                fill={ledBright > 0.08 ? ledColor : `${ledColor}55`}
                stroke={ledTel?.overloaded ? '#dc2626' : '#334155'}
                strokeWidth={1.3}
              />
              <rect x={-32} y={-39} width={88} height={14} rx={3} fill="#eceae3" stroke="#cbd5e1" strokeWidth={0.8} />
              <text x={12} y={-29} textAnchor="middle" fontSize={8.5} fontWeight={600} fontFamily="var(--font-mono)" fill="#1e293b">
                {led.label} · {Math.max(0, ledTel?.currentMa ?? 0).toFixed(1)}mA
              </text>
            </g>
          )}

          {/* HC-SR04 Ultrasonic module */}
          {hcsr04 && (
            <g
              transform="translate(335, 110)"
              onClick={() => selectComponent(hcsr04.id)}
              className="cursor-pointer"
            >
              <rect x={0} y={0} width={120} height={54} rx={5} fill="#1d4e89" stroke="#38bdf8" strokeWidth={1.4} />
              <circle cx={32} cy={27} r={18} fill="#cbd5e1" stroke="#475569" strokeWidth={2} />
              <circle cx={32} cy={27} r={11} fill="#0f172a" />
              <circle cx={88} cy={27} r={18} fill="#cbd5e1" stroke="#475569" strokeWidth={2} />
              <circle cx={88} cy={27} r={11} fill="#0f172a" />
              <text x={60} y={-6} textAnchor="middle" fontSize={9} fontFamily="var(--font-mono)" fill="#334155">
                {hcsr04.label} · {hcsr04.props.distanceCm ?? 42} cm
              </text>
            </g>
          )}
        </g>

        {/* Curved Color-Coded Jumper Wires (MCU -> Breadboard) */}
        <path
          d="M 227 170 C 270 170, 340 160, 423 160"
          fill="none"
          stroke={d13Hi ? '#10b981' : '#3b82f6'}
          strokeWidth={3.5}
          strokeLinecap="round"
        />
        <path
          d="M 562 172 C 585 172, 585 280, 620 280"
          fill="none"
          stroke="#1e293b"
          strokeWidth={3}
          strokeLinecap="round"
        />
        {hcsr04 && (
          <>
            <path d="M 227 196 C 280 250, 560 270, 660 245" fill="none" stroke="#fb923c" strokeWidth={2.5} strokeLinecap="round" />
            <path d="M 227 209 C 270 280, 540 295, 685 245" fill="none" stroke="#38bdf8" strokeWidth={2.5} strokeLinecap="round" />
          </>
        )}

        {/* Quick sensor distance slider hint */}
        {hcsr04 && (
          <text x={440} y={348} textAnchor="middle" fontSize={10.5} fontFamily="var(--font-mono)" fill="var(--text-muted)">
            Synchronized to MNA SPICE netlist · Click any component to inspect · Adjust HC-SR04 or R1 in real time
          </text>
        )}
      </svg>

      {hcsr04 && (
        <div
          className="mt-3 flex items-center gap-3 px-4 py-2 rounded-lg border"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
        >
          <span className="text-[11.5px] font-medium">HC-SR04 Target Distance</span>
          <input
            type="range"
            className="studio-slider w-40"
            min={2}
            max={400}
            value={Number(hcsr04.props.distanceCm ?? 42)}
            onChange={(e) => updateComponentProp(hcsr04.id, 'distanceCm', Number(e.target.value))}
          />
          <span className="font-mono-num text-[12px] font-semibold w-14 text-right" style={{ color: 'var(--accent)' }}>
            {hcsr04.props.distanceCm ?? 42} cm
          </span>
        </div>
      )}
    </div>
  )
}
