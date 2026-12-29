import React from 'react'
import type { ComponentTelemetry, PlacedComponent } from '../../types'
import { formatEng, getComponentDef } from '../../data/componentLibrary'

export const GRID_PX = 20

const BAND_COLORS = [
  '#1f2937', // 0 black
  '#78350f', // 1 brown
  '#dc2626', // 2 red
  '#ea580c', // 3 orange
  '#eab308', // 4 yellow
  '#16a34a', // 5 green
  '#2563eb', // 6 blue
  '#7c3aed', // 7 violet
  '#6b7280', // 8 gray
  '#f8fafc', // 9 white
]

export function resistorColorBands(ohms: number): string[] {
  if (!Number.isFinite(ohms) || ohms <= 0) return [BAND_COLORS[1], BAND_COLORS[0], BAND_COLORS[0], '#eab308']
  let exp = 0
  let mant = ohms
  while (mant >= 100) {
    mant /= 10
    exp++
  }
  while (mant < 10 && exp > -2) {
    mant *= 10
    exp--
  }
  const rounded = Math.round(mant)
  const d1 = Math.floor(rounded / 10) % 10
  const d2 = rounded % 10
  const mult = exp >= 0 && exp <= 9 ? BAND_COLORS[exp] : '#eab308'
  return [BAND_COLORS[d1] ?? '#1f2937', BAND_COLORS[d2] ?? '#1f2937', mult, '#d97706']
}

interface SymbolProps {
  comp: PlacedComponent
  telemetry?: ComponentTelemetry
  selected: boolean
}

export const ComponentSymbol: React.FC<SymbolProps> = ({ comp, telemetry, selected }) => {
  const def = getComponentDef(comp.kind)
  const sm = def.simModel?.type
  const stroke = selected ? 'var(--accent)' : 'var(--symbol-stroke)'
  const fill = 'var(--symbol-fill)'
  const overloaded = Boolean(telemetry?.overloaded)
  const brightness = telemetry?.brightness ?? 0
  const sw = 1.8

  switch (comp.kind === 'gnd' || comp.kind === 'arduino_uno' || comp.kind === 'arduino_nano' || comp.kind === 'arduino_mega' || comp.kind === 'esp32' || comp.kind === 'microbit' || comp.kind === 'hcsr04' || comp.kind === 'ldr' || comp.kind === 'pushbutton' || comp.kind === 'switch' || comp.kind === 'potentiometer' ? comp.kind : (sm ?? comp.kind)) {
    case 'gnd':
      return (
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round">
          <line x1={0} y1={-GRID_PX} x2={0} y2={0} />
          <line x1={-12} y1={0} x2={12} y2={0} />
          <line x1={-8} y1={5} x2={8} y2={5} />
          <line x1={-4} y1={10} x2={4} y2={10} />
        </g>
      )

    case 'resistor': {
      const rVal = Number(comp.props.resistance ?? comp.props.windingR ?? 220)
      const bands = resistorColorBands(rVal)
      return (
        <g>
          <line x1={-40} y1={0} x2={-22} y2={0} stroke={stroke} strokeWidth={sw} />
          <line x1={22} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
          <rect
            x={-22}
            y={-8}
            width={44}
            height={16}
            rx={3}
            fill={overloaded ? 'var(--err-soft)' : fill}
            stroke={overloaded ? 'var(--err)' : stroke}
            strokeWidth={sw}
          />
          {bands.map((b, i) => (
            <rect key={i} x={-15 + i * 8} y={-7.5} width={4} height={15} fill={b} opacity={0.92} />
          ))}
          <text
            y={-13}
            textAnchor="middle"
            fontSize={10}
            fontFamily="var(--font-mono)"
            fill="var(--text-secondary)"
          >
            {comp.label} · {formatEng(rVal, 'Ω')}
          </text>
        </g>
      )
    }

    case 'capacitor':
      return (
        <g>
          <line x1={-40} y1={0} x2={-5} y2={0} stroke={stroke} strokeWidth={sw} />
          <line x1={5} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
          <line x1={-5} y1={-14} x2={-5} y2={14} stroke={stroke} strokeWidth={2.5} />
          <line x1={5} y1={-14} x2={5} y2={14} stroke={stroke} strokeWidth={2.5} />
          <text y={-19} textAnchor="middle" fontSize={10} fontFamily="var(--font-mono)" fill="var(--text-secondary)">
            {comp.label} · {comp.props.capacitanceUf ?? 1}µF
          </text>
        </g>
      )

    case 'inductor':
      return (
        <g fill="none" stroke={stroke} strokeWidth={sw}>
          <line x1={-40} y1={0} x2={-24} y2={0} />
          <path d="M-24 0 A6 7 0 0 1 -12 0 A6 7 0 0 1 0 0 A6 7 0 0 1 12 0 A6 7 0 0 1 24 0" />
          <line x1={24} y1={0} x2={40} y2={0} />
          <text y={-14} textAnchor="middle" fontSize={10} stroke="none" fontFamily="var(--font-mono)" fill="var(--text-secondary)">
            {comp.label} · {comp.props.inductanceMh ?? 10}mH
          </text>
        </g>
      )

    case 'potentiometer': {
      const pos = Number(comp.props.position ?? 50)
      const wiperX = -18 + (pos / 100) * 36
      return (
        <g>
          <line x1={-40} y1={0} x2={-22} y2={0} stroke={stroke} strokeWidth={sw} />
          <line x1={22} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
          <rect x={-22} y={-8} width={44} height={16} rx={3} fill={fill} stroke={stroke} strokeWidth={sw} />
          <polyline points={`0,-40 0,-22 ${wiperX},-14 ${wiperX},-8`} fill="none" stroke="var(--accent)" strokeWidth={1.6} />
          <polygon points={`${wiperX},-8 ${wiperX - 4},-14 ${wiperX + 4},-14`} fill="var(--accent)" />
          <text y={21} textAnchor="middle" fontSize={10} fontFamily="var(--font-mono)" fill="var(--text-secondary)">
            {comp.label} · {pos}%
          </text>
        </g>
      )
    }

    case 'vsource':
    case 'dc_source':
    case 'battery':
    case 'lab_supply':
      if (def.pins.length === 1) {
        return (
          <g>
            <line x1={0} y1={-4} x2={0} y2={GRID_PX} stroke={stroke} strokeWidth={sw} />
            <circle cx={0} cy={-8} r={6} fill="var(--ok-soft)" stroke="var(--ok)" strokeWidth={1.6} />
            <text y={-19} textAnchor="middle" fontSize={9.5} fontWeight={600} fontFamily="var(--font-mono)" fill="var(--ok)">
              {def.shortName}
            </text>
          </g>
        )
      }
      if (def.pins[0]?.direction === 'right' || def.pins[0]?.direction === 'left') {
        return (
          <g>
            <rect x={-32} y={-20} width={64} height={40} rx={5} fill={fill} stroke={stroke} strokeWidth={sw} />
            <text y={-2} textAnchor="middle" fontSize={9.5} fontWeight={600} fontFamily="var(--font-mono)" fill="var(--text-primary)">{def.shortName}</text>
            <text y={11} textAnchor="middle" fontSize={8.5} fontFamily="var(--font-mono)" fill="var(--ok)">{comp.props.voltage ?? 5}V</text>
          </g>
        )
      }
      return (
        <g>
          <line x1={0} y1={-40} x2={0} y2={-18} stroke={stroke} strokeWidth={sw} />
          <line x1={0} y1={18} x2={0} y2={40} stroke={stroke} strokeWidth={sw} />
          <circle cx={0} cy={0} r={18} fill={overloaded ? 'var(--err-soft)' : fill} stroke={overloaded ? 'var(--err)' : stroke} strokeWidth={sw} />
          <line x1={-5} y1={-7} x2={5} y2={-7} stroke="var(--ok)" strokeWidth={1.8} />
          <line x1={0} y1={-12} x2={0} y2={-2} stroke="var(--ok)" strokeWidth={1.8} />
          <line x1={-5} y1={7} x2={5} y2={7} stroke="var(--text-muted)" strokeWidth={1.8} />
          <text x={24} y={4} fontSize={10.5} fontFamily="var(--font-mono)" fill="var(--text-primary)">
            {comp.label} {comp.props.voltage ?? 5}V
          </text>
        </g>
      )

    case 'ac_source':
      return (
        <g>
          <line x1={0} y1={-40} x2={0} y2={-18} stroke={stroke} strokeWidth={sw} />
          <line x1={0} y1={18} x2={0} y2={40} stroke={stroke} strokeWidth={sw} />
          <circle cx={0} cy={0} r={18} fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M-10 0 Q-5 -10 0 0 T10 0" fill="none" stroke="var(--accent)" strokeWidth={2} />
          <text x={24} y={-2} fontSize={10} fontFamily="var(--font-mono)" fill="var(--text-primary)">
            {comp.label} {comp.props.amplitude ?? 5}Vpk
          </text>
          <text x={24} y={10} fontSize={9.5} fontFamily="var(--font-mono)" fill="var(--text-muted)">
            {comp.props.frequency ?? 100}Hz {String(comp.props.waveform ?? 'sine')}
          </text>
        </g>
      )

    case 'diode':
    case 'zener':
      return (
        <g>
          <line x1={-40} y1={0} x2={-10} y2={0} stroke={stroke} strokeWidth={sw} />
          <line x1={10} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
          <polygon points="-10,-11 -10,11 10,0" fill={fill} stroke={stroke} strokeWidth={sw} />
          {sm === 'zener' ? (
            <polyline points="6,-13 10,-11 10,11 14,13" fill="none" stroke={stroke} strokeWidth={2.2} />
          ) : (
            <line x1={10} y1={-11} x2={10} y2={11} stroke={stroke} strokeWidth={2.2} />
          )}
          <text y={-16} textAnchor="middle" fontSize={10} fontFamily="var(--font-mono)" fill="var(--text-secondary)">
            {comp.label}
          </text>
        </g>
      )

    case 'led': {
      const color = String(comp.props.color ?? '#ef4444')
      return (
        <g>
          {brightness > 0.05 && (
            <circle
              cx={0}
              cy={0}
              r={16 + brightness * 10}
              fill={color}
              opacity={0.12 + brightness * 0.35}
            />
          )}
          <line x1={-40} y1={0} x2={-10} y2={0} stroke={stroke} strokeWidth={sw} />
          <line x1={10} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
          <polygon
            points="-10,-11 -10,11 10,0"
            fill={brightness > 0.08 ? color : fill}
            stroke={overloaded ? 'var(--err)' : stroke}
            strokeWidth={sw}
          />
          <line x1={10} y1={-11} x2={10} y2={11} stroke={stroke} strokeWidth={2.2} />
          <path d="M2,-13 L8,-20 M8,-20 L4,-19 M8,-20 L7,-16" stroke={brightness > 0.08 ? color : 'var(--text-muted)'} strokeWidth={1.3} fill="none" />
          <path d="M10,-11 L16,-18 M16,-18 L12,-17 M16,-18 L15,-14" stroke={brightness > 0.08 ? color : 'var(--text-muted)'} strokeWidth={1.3} fill="none" />
          <text y={22} textAnchor="middle" fontSize={10} fontFamily="var(--font-mono)" fill={overloaded ? 'var(--err)' : 'var(--text-secondary)'}>
            {comp.label} {telemetry ? `${Math.max(0, telemetry.currentMa).toFixed(1)}mA` : ''}
          </text>
        </g>
      )
    }

    case 'opamp':
      return (
        <g>
          <polygon points="-24,-30 -24,30 28,0" fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-40} y1={-20} x2={-24} y2={-20} stroke={stroke} strokeWidth={sw} />
          <line x1={-40} y1={20} x2={-24} y2={20} stroke={stroke} strokeWidth={sw} />
          <line x1={28} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
          <text x={-16} y={-16} fontSize={12} fontFamily="var(--font-mono)" fill="var(--text-primary)">+</text>
          <text x={-16} y={24} fontSize={13} fontFamily="var(--font-mono)" fill="var(--text-primary)">−</text>
          <text x={-2} y={4} textAnchor="middle" fontSize={8.5} fontFamily="var(--font-mono)" fill="var(--text-muted)">{def.shortName}</text>
          <text y={-35} textAnchor="middle" fontSize={10} fontFamily="var(--font-mono)" fill="var(--text-secondary)">
            {comp.label}
          </text>
        </g>
      )

    case 'bjt_npn':
    case 'bjt_pnp':
      return (
        <g>
          <circle cx={4} cy={0} r={22} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-40} y1={0} x2={-4} y2={0} stroke={stroke} strokeWidth={sw} />
          <line x1={-4} y1={-12} x2={-4} y2={12} stroke={stroke} strokeWidth={2.5} />
          <polyline points="-4,-6 20,-24 20,-40" fill="none" stroke={stroke} strokeWidth={sw} />
          <polyline points="-4,6 20,24 20,40" fill="none" stroke={stroke} strokeWidth={sw} />
          <polygon points={sm === 'bjt_pnp' ? '5,-13 12,-12 9,-19' : '15,20 8,19 12,13'} fill={stroke} />
          <text x={32} y={4} fontSize={10} fontFamily="var(--font-mono)" fill="var(--text-secondary)">{comp.label}</text>
        </g>
      )

    case 'pushbutton':
    case 'switch': {
      const closed = Boolean(comp.props.closed)
      return (
        <g>
          <line x1={-40} y1={0} x2={-14} y2={0} stroke={stroke} strokeWidth={sw} />
          <line x1={14} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
          <circle cx={-14} cy={0} r={3} fill={fill} stroke={stroke} strokeWidth={sw} />
          <circle cx={14} cy={0} r={3} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line
            x1={-14}
            y1={0}
            x2={14}
            y2={closed ? 0 : -13}
            stroke={closed ? 'var(--ok)' : stroke}
            strokeWidth={2.2}
          />
          <text y={-18} textAnchor="middle" fontSize={10} fontFamily="var(--font-mono)" fill="var(--text-secondary)">
            {comp.label} ({closed ? 'ON' : 'OFF'})
          </text>
        </g>
      )
    }

    case 'ldr':
      return (
        <g>
          <line x1={-40} y1={0} x2={-20} y2={0} stroke={stroke} strokeWidth={sw} />
          <line x1={20} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
          <circle cx={0} cy={0} r={19} fill={fill} stroke={stroke} strokeWidth={sw} />
          <rect x={-12} y={-6} width={24} height={12} rx={2} fill="none" stroke="var(--warn)" strokeWidth={1.6} />
          <text y={29} textAnchor="middle" fontSize={10} fontFamily="var(--font-mono)" fill="var(--text-secondary)">
            {comp.label} · {comp.props.lightPct ?? 60}%
          </text>
        </g>
      )

    case 'arduino_uno':
    case 'arduino_nano':
    case 'arduino_mega':
    case 'esp32':
    case 'microbit': {
      const w = def.width * GRID_PX
      const h = def.height * GRID_PX
      const isUno = comp.kind.startsWith('arduino')
      const bodyColor = isUno ? '#0f3d4c' : comp.kind === 'esp32' ? '#1e293b' : '#2b1d3d'
      const d13Hi = (telemetry?.pinVoltages?.D13 ?? telemetry?.pinVoltages?.GPIO2 ?? telemetry?.pinVoltages?.P0 ?? 0) > 2.5
      return (
        <g>
          <rect
            x={-w / 2}
            y={-h / 2}
            width={w}
            height={h}
            rx={8}
            fill={bodyColor}
            stroke={selected ? 'var(--accent)' : '#38bdf844'}
            strokeWidth={selected ? 2.4 : 1.5}
          />
          {/* USB port block */}
          <rect x={-22} y={-h / 2 - 4} width={44} height={16} rx={2} fill="#94a3b8" opacity={0.85} />
          {/* Built-in L LED */}
          <circle cx={18} cy={-h / 2 + 28} r={4.5} fill={d13Hi ? '#f59e0b' : '#334155'} />
          <text x={18} y={-h / 2 + 41} textAnchor="middle" fontSize={7.5} fontFamily="var(--font-mono)" fill="#94a3b8">
            L
          </text>
          <text x={0} y={-6} textAnchor="middle" fontSize={12} fontWeight={700} fontFamily="var(--font-mono)" fill="#e2e8f0">
            {def.shortName}
          </text>
          <text x={0} y={10} textAnchor="middle" fontSize={8.5} fontFamily="var(--font-mono)" fill="#7dd3fc">
            {comp.label} · {comp.props.vcc ?? 5}V
          </text>
          {/* Pin labels */}
          {def.pins.map((p) => (
            <g key={p.id}>
              <text
                x={p.direction === 'left' ? p.x * GRID_PX + 10 : p.x * GRID_PX - 10}
                y={p.y * GRID_PX + 3.5}
                textAnchor={p.direction === 'left' ? 'start' : 'end'}
                fontSize={9}
                fontFamily="var(--font-mono)"
                fill="#cbd5e1"
              >
                {p.label}
              </text>
            </g>
          ))}
        </g>
      )
    }

    case 'hcsr04': {
      const w = def.width * GRID_PX
      const h = def.height * GRID_PX
      const dist = Number(comp.props.distanceCm ?? 42)
      return (
        <g>
          <rect
            x={-w / 2}
            y={-h / 2}
            width={w}
            height={h}
            rx={6}
            fill="#173b5c"
            stroke={selected ? 'var(--accent)' : '#38bdf866'}
            strokeWidth={selected ? 2.2 : 1.5}
          />
          {/* Dual ultrasonic transducers */}
          <circle cx={-30} cy={-6} r={18} fill="#cbd5e1" stroke="#475569" strokeWidth={2} />
          <circle cx={-30} cy={-6} r={12} fill="#1e293b" />
          <circle cx={30} cy={-6} r={18} fill="#cbd5e1" stroke="#475569" strokeWidth={2} />
          <circle cx={30} cy={-6} r={12} fill="#1e293b" />
          <text x={0} y={-h / 2 - 7} textAnchor="middle" fontSize={10} fontFamily="var(--font-mono)" fill="var(--accent)">
            {comp.label} · {dist} cm
          </text>
          {def.pins.map((p) => (
            <text
              key={p.id}
              x={p.x * GRID_PX}
              y={p.y * GRID_PX - 9}
              textAnchor="middle"
              fontSize={7.5}
              fontFamily="var(--font-mono)"
              fill="#e2e8f0"
            >
              {p.label}
            </text>
          ))}
        </g>
      )
    }

    default: {
      const w = Math.max(2.5, def.width - 0.5) * GRID_PX
      const h = Math.max(2, def.height - 0.5) * GRID_PX
      return (
        <g>
          <rect
            x={-w / 2}
            y={-h / 2}
            width={w}
            height={h}
            rx={5}
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
          <text x={0} y={-2} textAnchor="middle" fontSize={11} fontWeight={600} fontFamily="var(--font-mono)" fill="var(--text-primary)">
            {def.shortName}
          </text>
          <text x={0} y={11} textAnchor="middle" fontSize={9} fontFamily="var(--font-mono)" fill="var(--text-muted)">
            {comp.label}
          </text>
          {def.pins.map((p) => (
            <text
              key={p.id}
              x={
                p.direction === 'left'
                  ? -w / 2 + 6
                  : p.direction === 'right'
                    ? w / 2 - 6
                    : p.x * GRID_PX
              }
              y={
                p.direction === 'bottom'
                  ? h / 2 - 6
                  : p.direction === 'top'
                    ? -h / 2 + 11
                    : p.y * GRID_PX + 3
              }
              textAnchor={p.direction === 'left' ? 'start' : p.direction === 'right' ? 'end' : 'middle'}
              fontSize={8}
              fontFamily="var(--font-mono)"
              fill="var(--text-secondary)"
            >
              {p.label}
            </text>
          ))}
        </g>
      )
    }
  }
}
