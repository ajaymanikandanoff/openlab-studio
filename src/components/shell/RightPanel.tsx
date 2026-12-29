import React, { useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, RotateCw, Sparkles, Trash2, Wrench } from 'lucide-react'
import { useLabStore } from '../../store/useLabStore'
import { formatEng, getComponentDef } from '../../data/componentLibrary'
import { pinKey } from '../../engines/spice/netlist'
import type { OrchestratorSnapshot } from '../../engines/orchestrator'

interface RightPanelProps {
  snap: OrchestratorSnapshot
}

export const RightPanel: React.FC<RightPanelProps> = ({ snap }) => {
  const {
    rightPanelOpen,
    rightTab,
    setRightTab,
    components,
    selectedComponentId,
    selectedWireId,
    wires,
    updateComponentProp,
    rotateComponent,
    deleteComponent,
    deleteWire,
    firmware,
    updateFirmware,
    applyQuickFix,
  } = useLabStore()

  const [mentorQuestion, setMentorQuestion] = useState('')
  const [mentorReplies, setMentorReplies] = useState<{ q: string; a: string }[]>([])

  if (!rightPanelOpen) return null

  const selected = components.find((c) => c.id === selectedComponentId) ?? null
  const selectedWire = wires.find((w) => w.id === selectedWireId) ?? null
  const selectedDef = selected ? getComponentDef(selected.kind) : null
  const selectedTel = selected ? snap.sim.componentTelemetry[selected.id] : null

  const handleAskMentor = (e: React.FormEvent) => {
    e.preventDefault()
    const q = mentorQuestion.trim()
    if (!q) return
    const ql = q.toLowerCase()
    let answer = ''
    if (ql.includes('gnd') || ql.includes('ground') || ql.includes('0v')) {
      answer = snap.netlist.hasGround
        ? `Your circuit has a valid GND (node 0) reference. Active nodes solved: ${snap.netlist.nodeCount}.`
        : 'Missing GND reference! Modified Nodal Analysis needs node 0. Click "Add GND symbol" in Diagnostics or place GND from Sources.'
    } else if (ql.includes('led') || ql.includes('resistor') || ql.includes('current')) {
      const led = components.find((c) => c.kind === 'led')
      const tel = led ? snap.sim.componentTelemetry[led.id] : null
      answer = led && tel
        ? `${led.label} currently has Vf = ${tel.voltageDrop.toFixed(2)}V and I = ${tel.currentMa.toFixed(2)}mA. For a 5V source and red LED (~1.9V), R = (5 - 1.9) / 0.015 ≈ 207Ω (220Ω standard).`
        : 'No LED found on the active bench. Place an LED and pair it with a 220Ω–330Ω series resistor.'
    } else if (ql.includes('scope') || ql.includes('wave') || ql.includes('oscilloscope')) {
      answer = 'Use the bottom Oscilloscope dock to probe any two electrical nodes (CH1 cyan / CH2 orange). Adjust timebase (ms/div) for AC frequency or blink speed.'
    } else {
      const topDiag = snap.diagnostics[0]
      answer = topDiag
        ? `[Offline Rule Engine] ${topDiag.title}: ${topDiag.detail} (Connect optional local Ollama or BYOK API key in Phase 6 for free-form LLM debugging.)`
        : 'All nodes converged nominally. Try probing CH1/CH2 or adjusting component values in the Inspector.'
    }
    setMentorReplies((prev) => [{ q, a: answer }, ...prev.slice(0, 6)])
    setMentorQuestion('')
  }

  return (
    <aside
      className="w-72 shrink-0 flex flex-col border-l overflow-hidden"
      style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
    >
      {/* Tabs */}
      <div className="flex border-b p-1.5 gap-1" style={{ borderColor: 'var(--border-subtle)' }}>
        {(
          [
            ['inspector', 'Inspector'],
            ['firmware', 'Firmware'],
            ['mentor', 'AI Mentor'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setRightTab(id)}
            className="flex-1 py-1 text-[11.5px] font-medium rounded transition-colors"
            style={{
              backgroundColor: rightTab === id ? 'var(--bg-elevated)' : 'transparent',
              color: rightTab === id ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Inspector */}
      {rightTab === 'inspector' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {selected && selectedDef ? (
            <>
              <div className="flex items-start justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num text-[11px] font-semibold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                      {selected.label}
                    </span>
                    <span className="text-[12.5px] font-semibold">{selectedDef.name}</span>
                  </div>
                  <div className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--text-muted)' }}>
                    {selectedDef.description}
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button
                    onClick={() => rotateComponent(selected.id)}
                    className="btn-icon w-6 h-6"
                    title="Rotate 90° (R)"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => deleteComponent(selected.id)}
                    className="btn-icon w-6 h-6"
                    style={{ color: 'var(--err)' }}
                    title="Delete component"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Live Telemetry Readout */}
              {selectedTel && (
                <div
                  className="rounded-md border p-2.5 grid grid-cols-2 gap-2"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Current
                    </div>
                    <div
                      className="font-mono-num text-[13px] font-semibold mt-0.5"
                      style={{ color: selectedTel.overloaded ? 'var(--err)' : 'var(--text-primary)' }}
                    >
                      {formatEng(selectedTel.currentMa / 1000, 'A', 2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      ΔV / Power
                    </div>
                    <div className="font-mono-num text-[13px] font-semibold mt-0.5">
                      {selectedTel.voltageDrop.toFixed(2)} V
                    </div>
                  </div>
                  <div className="col-span-2 pt-1.5 border-t flex items-center justify-between text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Power dissipation</span>
                    <span className="font-mono-num">{selectedTel.powerMw.toFixed(1)} mW</span>
                  </div>
                </div>
              )}

              {/* Properties */}
              {selectedDef.propertySpecs.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-[10.5px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Parameters
                  </div>
                  {selectedDef.propertySpecs.map((spec) => {
                    const rawVal = selected.props[spec.key]
                    if (spec.type === 'range') {
                      const num = Number(rawVal ?? spec.min ?? 0)
                      return (
                        <div key={spec.key} className="space-y-1">
                          <div className="flex justify-between text-[11.5px]">
                            <span style={{ color: 'var(--text-secondary)' }}>{spec.label}</span>
                            <span className="font-mono-num font-medium" style={{ color: 'var(--accent)' }}>
                              {num} {spec.unit ?? ''}
                            </span>
                          </div>
                          <input
                            type="range"
                            className="studio-slider w-full"
                            min={spec.min}
                            max={spec.max}
                            step={spec.step}
                            value={num}
                            onChange={(e) => updateComponentProp(selected.id, spec.key, Number(e.target.value))}
                          />
                        </div>
                      )
                    }
                    if (spec.type === 'boolean') {
                      const checked = Boolean(rawVal)
                      return (
                        <label
                          key={spec.key}
                          className="flex items-center justify-between px-2.5 py-1.5 rounded-md border cursor-pointer"
                          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)' }}
                        >
                          <span className="text-[12px]">{spec.label}</span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => updateComponentProp(selected.id, spec.key, e.target.checked)}
                          />
                        </label>
                      )
                    }
                    if (spec.type === 'select' && spec.options) {
                      return (
                        <div key={spec.key} className="space-y-1">
                          <label className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                            {spec.label}
                          </label>
                          <select
                            value={String(rawVal ?? '')}
                            onChange={(e) => {
                              const opt = e.target.value
                              const asNum = Number(opt)
                              updateComponentProp(
                                selected.id,
                                spec.key,
                                Number.isFinite(asNum) && !opt.startsWith('#') ? asNum : opt,
                              )
                            }}
                            className="w-full px-2 py-1.5 rounded-md border text-[12px] focus:outline-none focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: 'var(--bg-input)',
                              borderColor: 'var(--border)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            {spec.options.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )
                    }
                    return (
                      <div key={spec.key} className="space-y-1">
                        <label className="text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                          {spec.label} {spec.unit ? `(${spec.unit})` : ''}
                        </label>
                        <input
                          type="number"
                          min={spec.min}
                          max={spec.max}
                          step={spec.step}
                          value={Number(rawVal ?? 0)}
                          onChange={(e) => updateComponentProp(selected.id, spec.key, Number(e.target.value))}
                          className="w-full px-2 py-1.5 rounded-md border font-mono-num text-[12px] focus:outline-none focus:border-[var(--accent)]"
                          style={{
                            backgroundColor: 'var(--bg-input)',
                            borderColor: 'var(--border)',
                            color: 'var(--text-primary)',
                          }}
                        />
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Pin Node Voltages */}
              <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10.5px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Terminal Nodes
                </div>
                <div className="space-y-1">
                  {selectedDef.pins.map((pin) => {
                    const nid = snap.netlist.pinToNode[pinKey(selected.id, pin.id)]
                    const netName = nid !== undefined ? snap.netlist.nodeNames[nid] : 'NC'
                    const v = nid !== undefined ? snap.sim.nodeVoltages[nid] : undefined
                    return (
                      <div
                        key={pin.id}
                        className="flex items-center justify-between px-2 py-1 rounded text-[11.5px]"
                        style={{ backgroundColor: 'var(--bg-input)' }}
                      >
                        <span className="font-mono-num font-medium">{pin.label}</span>
                        <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {netName}
                        </span>
                        <span
                          className="font-mono-num font-medium"
                          style={{
                            color:
                              v === undefined
                                ? 'var(--text-muted)'
                                : Math.abs(v) > 3.5
                                  ? 'var(--ok)'
                                  : Math.abs(v) > 0.2
                                    ? 'var(--accent)'
                                    : 'var(--text-secondary)',
                          }}
                        >
                          {v !== undefined ? `${v.toFixed(2)} V` : '—'}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </>
          ) : selectedWire ? (
            <div className="space-y-3">
              <div className="text-[12.5px] font-semibold">Selected Wire</div>
              <div className="text-[11.5px] font-mono-num space-y-1" style={{ color: 'var(--text-secondary)' }}>
                <div>From: {selectedWire.from.componentId}:{selectedWire.from.pinId}</div>
                <div>To: {selectedWire.to.componentId}:{selectedWire.to.pinId}</div>
              </div>
              <button
                onClick={() => deleteWire(selectedWire.id)}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md border text-[12px]"
                style={{ borderColor: 'var(--err)', color: 'var(--err)', backgroundColor: 'var(--err-soft)' }}
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Wire
              </button>
            </div>
          ) : (
            <div className="py-10 text-center space-y-2">
              <div className="text-[12.5px] font-medium">No selection</div>
              <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Click any component or wire on the canvas to inspect node voltages, currents, and edit parameters.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Firmware Live Preview (Phase 3 will swap in full Monaco + avr8js + Blockly) */}
      {rightTab === 'firmware' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-2.5 border-b space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-mono-num font-semibold" style={{ color: 'var(--accent)' }}>
                sketch.ino · ATmega328P
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--ok-soft)', color: 'var(--ok)' }}>
                LIVE SYNC
              </span>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span style={{ color: 'var(--text-secondary)' }}>Blink Period</span>
                <span className="font-mono-num">{firmware.blinkPeriodMs} ms</span>
              </div>
              <input
                type="range"
                className="studio-slider w-full"
                min={100}
                max={2000}
                step={50}
                value={firmware.blinkPeriodMs}
                onChange={(e) => updateFirmware({ blinkPeriodMs: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span style={{ color: 'var(--text-secondary)' }}>PWM Duty (D11~)</span>
                <span className="font-mono-num">{firmware.pwmDutyPct}%</span>
              </div>
              <input
                type="range"
                className="studio-slider w-full"
                min={0}
                max={100}
                step={5}
                value={firmware.pwmDutyPct}
                onChange={(e) => updateFirmware({ pwmDutyPct: Number(e.target.value) })}
              />
            </div>
          </div>
          <textarea
            value={firmware.code}
            onChange={(e) => updateFirmware({ code: e.target.value })}
            spellCheck={false}
            className="flex-1 w-full p-2.5 resize-none font-mono-num text-[11px] leading-relaxed focus:outline-none"
            style={{ backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)' }}
          />
          <div className="px-2.5 py-1.5 border-t text-[10.5px]" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
            Phase 3 upgrades this editor to Monaco + Blockly + <code className="font-mono-num">avr8js</code>.
          </div>
        </div>
      )}

      {/* Offline Deterministic AI Lab Mentor */}
      {rightTab === 'mentor' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold">
              <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>Contextual Circuit Diagnostics</span>
            </div>
            {snap.diagnostics.map((d) => {
              const Icon = d.severity === 'error' ? AlertTriangle : d.severity === 'warning' ? Wrench : CheckCircle2
              const color = d.severity === 'error' ? 'var(--err)' : d.severity === 'warning' ? 'var(--warn)' : 'var(--ok)'
              return (
                <div
                  key={d.id}
                  className="p-2 rounded-md border space-y-1"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-start gap-1.5 text-[11.5px] font-medium" style={{ color }}>
                    <Icon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{d.title}</span>
                  </div>
                  <p className="text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                    {d.detail}
                  </p>
                  {d.fixLabel && d.fixAction && d.fixAction !== 'reset_sim' && (
                    <button
                      onClick={() => applyQuickFix(d.fixAction as 'add_gnd' | 'add_led_resistor' | 'open_inspector', d.componentId)}
                      className="text-[10.5px] font-medium px-2 py-0.5 rounded border mt-1"
                      style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                    >
                      {d.fixLabel}
                    </button>
                  )}
                </div>
              )
            })}

            {mentorReplies.length > 0 && (
              <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                {mentorReplies.map((r, i) => (
                  <div key={i} className="space-y-1 text-[11px]">
                    <div className="font-medium" style={{ color: 'var(--text-primary)' }}>Q: {r.q}</div>
                    <div className="p-2 rounded border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                      {r.a}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <form onSubmit={handleAskMentor} className="p-2 border-t space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex gap-1">
              <input
                type="text"
                value={mentorQuestion}
                onChange={(e) => setMentorQuestion(e.target.value)}
                placeholder="Ask about LED, GND, scope…"
                className="flex-1 px-2 py-1 rounded border text-[11.5px] focus:outline-none focus:border-[var(--accent)]"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded text-[11.5px] font-medium"
                style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
              >
                Ask
              </button>
            </div>
            <div className="flex items-center gap-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
              <Info className="w-3 h-3" />
              <span>Offline rule engine · BYOK Ollama/Gemini in Phase 6</span>
            </div>
          </form>
        </div>
      )}
    </aside>
  )
}
