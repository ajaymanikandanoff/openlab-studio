import React, { useEffect, useRef } from 'react'
import { useLabStore } from '../../store/useLabStore'
import type { OrchestratorSnapshot } from '../../engines/orchestrator'

interface LogicAnalyzerProps {
  snap: OrchestratorSnapshot
}

const CHANNELS = [
  { id: 'D13', label: 'CH0 · D13 (LED)', color: '#10b981' },
  { id: 'D11', label: 'CH1 · D11~ (PWM)', color: '#22d3ee' },
  { id: 'D9', label: 'CH2 · D9 (TRIG)', color: '#f59e0b' },
  { id: 'ECHO', label: 'CH3 · D10 (ECHO)', color: '#fb923c' },
]

/**
 * Multi-channel digital timing diagram decoder driven by the live orchestrator MCU pins & HC-SR04.
 */
export const LogicAnalyzer: React.FC<LogicAnalyzerProps> = ({ snap }) => {
  const { theme, components, firmware } = useLabStore()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const historyRef = useRef<Record<string, number[]>>({
    D13: [],
    D11: [],
    D9: [],
    ECHO: [],
  })

  useEffect(() => {
    const unoId = components.find((c) => c.kind.startsWith('arduino') || c.kind === 'esp32')?.id
    const pins = unoId ? snap.mcuPins[unoId] : undefined
    const d13 = pins?.D13?.value ?? pins?.GPIO2?.value ?? 0
    const d11 = pins?.D11?.value ?? pins?.GPIO4?.value ?? 0
    const d9 = pins?.D9?.value ?? 0
    const echo = snap.sim.componentTelemetry.sr04?.pinVoltages?.ECHO ?? 0
    const values: Record<string, number> = {
      D13: d13 > 0.5 ? 1 : 0,
      D11: d11 > 0.05 ? 1 : 0,
      D9: d9 > 0.5 ? 1 : 0,
      ECHO: echo > 2.5 ? 1 : 0,
    }
    const maxPts = 120
    for (const ch of CHANNELS) {
      const arr = historyRef.current[ch.id]
      arr.push(values[ch.id])
      if (arr.length > maxPts) arr.shift()
    }

    const canvas = canvasRef.current
    if (!canvas || !canvas.parentElement) return
    const w = Math.max(240, canvas.parentElement.clientWidth)
    const h = Math.max(100, canvas.parentElement.clientHeight)
    const dpr = window.devicePixelRatio || 1
    canvas.width = w * dpr
    canvas.height = h * dpr
    canvas.style.width = `${w}px`
    canvas.style.height = `${h}px`

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.scale(dpr, dpr)

    const dark = theme === 'dark'
    ctx.fillStyle = dark ? '#0b0f14' : '#f8fafc'
    ctx.fillRect(0, 0, w, h)

    const rowH = h / CHANNELS.length
    const labelW = 135

    CHANNELS.forEach((ch, idx) => {
      const top = idx * rowH
      ctx.strokeStyle = dark ? '#1c2430' : '#e2e8f0'
      ctx.beginPath()
      ctx.moveTo(0, top + rowH)
      ctx.lineTo(w, top + rowH)
      ctx.stroke()

      ctx.fillStyle = ch.color
      ctx.font = '10.5px "JetBrains Mono", monospace'
      ctx.fillText(ch.label, 10, top + rowH / 2 + 4)

      const arr = historyRef.current[ch.id]
      if (arr.length < 2) return
      const plotW = w - labelW - 12
      const stepX = plotW / (maxPts - 1)
      const yHi = top + 8
      const yLo = top + rowH - 8

      ctx.strokeStyle = ch.color
      ctx.lineWidth = 1.8
      ctx.beginPath()
      arr.forEach((val, i) => {
        const x = labelW + i * stepX
        const y = val ? yHi : yLo
        if (i === 0) ctx.moveTo(x, y)
        else {
          const prevY = arr[i - 1] ? yHi : yLo
          if (prevY !== y) ctx.lineTo(x, prevY)
          ctx.lineTo(x, y)
        }
      })
      ctx.stroke()
    })
  }, [snap.timeSec, snap.mcuPins, snap.sim.componentTelemetry, theme, components, firmware])

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="flex-1 relative overflow-hidden">
        <canvas ref={canvasRef} className="block w-full h-full" />
      </div>
      <div
        className="px-3 py-1 border-t flex items-center justify-between font-mono-num text-[10.5px]"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        <span>4-Channel Digital Logic Capture · Blink {firmware.blinkPeriodMs}ms</span>
        <span>PWM D11~ Duty: {firmware.pwmDutyPct}%</span>
      </div>
    </div>
  )
}
