import React, { useState } from 'react'
import { jsPDF } from 'jspdf'
import { CheckCircle2, FileDown, FlaskConical, Play } from 'lucide-react'
import { EXPERIMENT_TEMPLATES } from '../../data/experimentTemplates'
import { useLabStore } from '../../store/useLabStore'
import { orchestrator, type OrchestratorSnapshot } from '../../engines/orchestrator'

interface LabManualsProps {
  snap: OrchestratorSnapshot
}

export const LabManuals: React.FC<LabManualsProps> = ({ snap }) => {
  const { loadTemplate, setActiveEngine, firmware } = useLabStore()
  const [studentName, setStudentName] = useState('Engineering Student')
  const [rollNo, setRollNo] = useState('2026-ECE-001')
  const [selectedId, setSelectedId] = useState(EXPERIMENT_TEMPLATES[0].id)

  const selected = EXPERIMENT_TEMPLATES.find((t) => t.id === selectedId) ?? EXPERIMENT_TEMPLATES[0]

  const handleLoadLab = (tplId: string) => {
    const tpl = EXPERIMENT_TEMPLATES.find((t) => t.id === tplId)
    if (!tpl) return
    loadTemplate(tpl)
    orchestrator.reset()
    if (tpl.category === 'IoT') setActiveEngine('iot')
    else if (tpl.category === 'Robotics') setActiveEngine(tpl.id.includes('arm') ? 'arm' : 'robotics')
    else setActiveEngine('circuits')
  }

  const handleExportPdf = () => {
    const doc = new jsPDF()
    doc.setFontSize(18)
    doc.text('OpenLab Studio — Verified Lab Report', 14, 20)
    doc.setFontSize(11)
    doc.text(`Experiment: ${selected.name}`, 14, 32)
    doc.text(`Course Outcome: ${selected.courseOutcome ?? 'CO1'}  |  Difficulty: ${selected.difficulty}`, 14, 39)
    doc.text(`Student: ${studentName}  |  Roll No: ${rollNo}`, 14, 46)
    doc.text(`Date: ${new Date().toLocaleString()}`, 14, 53)

    doc.setLineWidth(0.3)
    doc.line(14, 58, 196, 58)

    doc.setFontSize(13)
    doc.text('1. Aim & Description', 14, 68)
    doc.setFontSize(10)
    doc.text(doc.splitTextToSize(selected.description, 180), 14, 75)

    doc.setFontSize(13)
    doc.text('2. Bill of Materials', 14, 96)
    doc.setFontSize(9.5)
    let y = 104
    selected.components.forEach((c) => {
      if (y > 265) return
      doc.text(`• ${c.label} (${c.kind})`, 18, y)
      y += 6
    })

    doc.setFontSize(13)
    doc.text('3. Live Simulation Audit Snapshot', 14, y + 6)
    doc.setFontSize(9.5)
    doc.text(`Simulation Time: ${snap.timeSec.toFixed(3)} s | Active Nodes: ${snap.netlist.nodeCount} | Converged: ${snap.sim.converged ? 'YES' : 'NO'}`, 14, y + 14)

    doc.setFontSize(13)
    doc.text('4. Firmware Listing (Excerpt)', 14, y + 26)
    doc.setFont('courier', 'normal')
    doc.setFontSize(8.5)
    doc.text(doc.splitTextToSize((firmware.code || selected.firmware.code).slice(0, 750), 180), 14, y + 34)

    doc.save(`${selected.id}-lab-report.pdf`)
  }

  return (
    <div className="flex-1 flex overflow-hidden min-h-0">
      {/* Experiment list */}
      <div
        className="w-80 shrink-0 border-r overflow-y-auto p-3 space-y-2"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2 text-[12px] font-semibold pb-1">
          <FlaskConical className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <span>Lab Manuals ({EXPERIMENT_TEMPLATES.length})</span>
        </div>
        {EXPERIMENT_TEMPLATES.map((tpl) => {
          const active = tpl.id === selectedId
          return (
            <button
              key={tpl.id}
              onClick={() => setSelectedId(tpl.id)}
              className="w-full text-left p-2.5 rounded-lg border transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
              }}
            >
              <div className="text-[12px] font-medium" style={{ color: 'var(--text-primary)' }}>
                {tpl.name}
              </div>
              <div className="flex items-center gap-1.5 mt-1 text-[10px] font-mono-num">
                <span className="px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--accent)' }}>
                  {tpl.category}
                </span>
                <span style={{ color: 'var(--text-muted)' }}>{tpl.courseOutcome ?? 'OBE Mapped'}</span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Selected Manual Details + Rubric + PDF Export */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b" style={{ borderColor: 'var(--border)' }}>
            <div>
              <div className="font-mono-num text-[11px] uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                {selected.courseOutcome ?? 'CO1'} · {selected.difficulty} · {selected.category}
              </div>
              <h1 className="text-xl font-semibold mt-1">{selected.name}</h1>
              <p className="text-[13px] mt-1.5" style={{ color: 'var(--text-secondary)' }}>
                {selected.description}
              </p>
            </div>
            <button
              onClick={() => handleLoadLab(selected.id)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-md text-[12px] font-medium"
              style={{ backgroundColor: 'var(--ok)', color: '#fff' }}
            >
              <Play className="w-3.5 h-3.5" /> Launch Experiment
            </button>
          </div>

          {/* Automated Rubric Checklist */}
          <div className="rounded-lg border p-4 space-y-2.5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}>
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              OBE Rubric Auto-Check (Live Bench Status)
            </div>
            {[
              { ok: snap.netlist.hasGround, label: 'Valid Ground (node 0) reference established' },
              { ok: snap.sim.converged, label: `MNA SPICE solver converged (${snap.netlist.nodeCount} nodes)` },
              { ok: snap.diagnostics.every((d) => d.severity !== 'error'), label: 'Zero electrical safety / short-circuit faults' },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-2 text-[12px]">
                <CheckCircle2 className="w-4 h-4" style={{ color: item.ok ? 'var(--ok)' : 'var(--text-muted)' }} />
                <span style={{ color: item.ok ? 'var(--text-primary)' : 'var(--text-muted)' }}>{item.label}</span>
              </div>
            ))}
          </div>

          {/* PDF Lab Report Export */}
          <div className="rounded-lg border p-4 space-y-3" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}>
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Export One-Click PDF Lab Report (jsPDF)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>Student Name</label>
                <input
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  className="w-full mt-1 px-2.5 py-1.5 rounded border text-[12px]"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
              </div>
              <div>
                <label className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>Roll / Registration ID</label>
                <input
                  value={rollNo}
                  onChange={(e) => setRollNo(e.target.value)}
                  className="w-full mt-1 px-2.5 py-1.5 rounded border font-mono-num text-[12px]"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
              </div>
            </div>
            <button
              onClick={handleExportPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-md text-[12px] font-medium"
              style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
            >
              <FileDown className="w-4 h-4" /> Download PDF Lab Report
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
