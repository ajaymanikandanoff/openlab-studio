import React, { useRef, useState } from 'react'
import {
  Activity,
  Bot,
  Box,
  Cpu,
  Download,
  FileCode2,
  FlaskConical,
  LayoutGrid,
  Moon,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Radio,
  Redo2,
  RotateCcw,
  StepForward,
  Sun,
  Undo2,
  Upload,
} from 'lucide-react'
import type { EngineTab, ProjectDoc } from '../../types'
import { useLabStore } from '../../store/useLabStore'
import { orchestrator, type OrchestratorSnapshot } from '../../engines/orchestrator'
import {
  exportBomCsv,
  exportKiCadNetlist,
  exportSpiceDeck,
  serializeProject,
  triggerDownload,
} from '../../engines/spice/exports'
import { EXPERIMENT_TEMPLATES } from '../../data/experimentTemplates'
import { LandingHub } from './LandingHub'

interface TopBarProps {
  snap: OrchestratorSnapshot
}

const ENGINE_TABS: { id: EngineTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'circuits', label: 'Circuits', icon: Activity },
  { id: 'code', label: 'Code', icon: FileCode2 },
  { id: 'iot', label: 'IoT', icon: Radio },
  { id: 'robotics', label: 'Robotics', icon: Bot },
  { id: 'arm', label: '6-DOF', icon: Cpu },
  { id: 'pcb', label: 'PCB', icon: LayoutGrid },
  { id: 'manuals', label: 'Manuals', icon: FlaskConical },
]

export const TopBar: React.FC<TopBarProps> = ({ snap }) => {
  const {
    projectName,
    setProjectName,
    theme,
    toggleTheme,
    activeEngine,
    setActiveEngine,
    isRunning,
    setRunning,
    simSpeed,
    setSimSpeed,
    undo,
    redo,
    historyPast,
    historyFuture,
    components,
    getProjectDoc,
    importProject,
    loadTemplate,
    sidebarOpen,
    toggleSidebar,
    rightPanelOpen,
    toggleRightPanel,
    bottomDockOpen,
    toggleBottomDock,
  } = useLabStore()

  const [exportOpen, setExportOpen] = useState(false)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [hubOpen, setHubOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleToggleRun = () => {
    const next = !isRunning
    setRunning(next)
    orchestrator.setRunning(next)
  }

  const handleStep = () => {
    setRunning(false)
    orchestrator.setRunning(false)
    orchestrator.stepOnce(0.005)
  }

  const handleReset = () => {
    orchestrator.reset()
  }

  const handleSpeedChange = (val: number) => {
    setSimSpeed(val)
    orchestrator.setSpeed(val)
  }

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const doc = JSON.parse(text) as ProjectDoc
      importProject(doc)
    } catch {
      alert('Invalid JaX Studio JSON project file.')
    } finally {
      e.target.value = ''
    }
  }

  const hasError = snap.diagnostics.some((d) => d.severity === 'error')
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'jax-project'

  return (
    <>
      <header
        className="h-11 shrink-0 flex items-center justify-between gap-1.5 px-2 border-b select-none"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
      >
        {/* Left: Brand (opens Home Hub) & Editable Project Name */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={toggleSidebar}
            className="btn-icon w-6 h-6"
            data-active={sidebarOpen}
            title="Toggle component sidebar"
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setHubOpen(true)}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded hover:bg-[var(--bg-hover)] transition-colors"
            title="Open JaX Studio Home Hub"
          >
            <div
              className="w-5 h-5 rounded flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Box className="w-3.5 h-3.5" />
            </div>
            <span className="font-bold text-[12.5px] tracking-tight whitespace-nowrap">JaX Studio</span>
          </button>

          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            aria-label="Project name"
            className="hidden 2xl:block bg-transparent border border-transparent hover:border-[var(--border)] focus:border-[var(--accent)] focus:outline-none rounded px-1.5 py-0.5 text-[11.5px] font-medium truncate w-36"
            style={{ color: 'var(--text-secondary)' }}
          />
        </div>

        {/* Center: Compact Engine Tabs (all fit cleanly at 1280px) */}
        <nav
          className="hidden lg:flex items-center gap-0.5 rounded-md p-0.5 border"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
        >
          {ENGINE_TABS.map((tab) => {
            const Icon = tab.icon
            const active = activeEngine === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setActiveEngine(tab.id)}
                className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                <Icon className="w-3 h-3" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </nav>

        {/* Right: Transport + Latency + Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <div
            className="flex items-center gap-0.5 px-0.5 py-0.5 rounded border"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)' }}
          >
            <button
              onClick={handleToggleRun}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium"
              style={{
                backgroundColor: isRunning ? 'var(--ok-soft)' : 'var(--warn-soft)',
                color: isRunning ? 'var(--ok)' : 'var(--warn)',
              }}
              title={isRunning ? 'Pause simulation' : 'Run simulation'}
            >
              {isRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{isRunning ? 'Run' : 'Paused'}</span>
            </button>
            <button onClick={handleStep} className="btn-icon w-6 h-6" title="Single step (5 ms)">
              <StepForward className="w-3 h-3" />
            </button>
            <button onClick={handleReset} className="btn-icon w-6 h-6" title="Reset simulation">
              <RotateCcw className="w-3 h-3" />
            </button>
            <select
              value={simSpeed}
              onChange={(e) => handleSpeedChange(Number(e.target.value))}
              aria-label="Simulation speed"
              className="bg-transparent text-[10.5px] font-mono-num px-0.5 py-0.5 rounded focus:outline-none cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <option value={0.1}>0.1x</option>
              <option value={0.5}>0.5x</option>
              <option value={1}>1.0x</option>
              <option value={2}>2.0x</option>
              <option value={5}>5.0x</option>
            </select>
          </div>

          <div
            className="hidden xl:flex items-center gap-1 px-1.5 py-1 rounded border font-mono-num text-[10.5px]"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            title="Real MNA solver latency & FPS"
          >
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: hasError ? 'var(--err)' : isRunning ? 'var(--ok)' : 'var(--warn)' }} />
            <span>{snap.stepLatencyMs.toFixed(2)}ms</span>
            <span>·</span>
            <span>{snap.fps}fps</span>
          </div>

          <div className="hidden xl:flex items-center">
            <button onClick={undo} disabled={historyPast.length === 0} className="btn-icon w-6 h-6" title="Undo (Ctrl+Z)">
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button onClick={redo} disabled={historyFuture.length === 0} className="btn-icon w-6 h-6" title="Redo (Ctrl+Y)">
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Templates */}
          <div className="relative">
            <button
              onClick={() => { setTemplatesOpen((o) => !o); setExportOpen(false) }}
              className="px-2 py-1 rounded border text-[11px] font-medium hover:bg-[var(--bg-hover)]"
              style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            >
              Labs
            </button>
            {templatesOpen && (
              <div
                className="absolute right-0 mt-1.5 w-80 max-h-96 overflow-y-auto rounded-lg border p-1.5 z-50"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-float)' }}
              >
                <div className="px-2 py-1 text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Verified JaX Studio Labs ({EXPERIMENT_TEMPLATES.length})
                </div>
                {EXPERIMENT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={() => {
                      loadTemplate(tpl)
                      orchestrator.reset()
                      if (tpl.category === 'IoT') setActiveEngine('iot')
                      else if (tpl.category === 'Robotics') setActiveEngine(tpl.id.includes('arm') ? 'arm' : 'robotics')
                      setTemplatesOpen(false)
                    }}
                    className="w-full text-left px-2 py-1.5 rounded hover:bg-[var(--bg-hover)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-medium">{tpl.name}</span>
                      <span className="text-[10px] font-mono-num px-1 rounded" style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
                        {tpl.category}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Export */}
          <div className="relative">
            <button
              onClick={() => { setExportOpen((o) => !o); setTemplatesOpen(false) }}
              className="btn-icon w-6 h-6"
              title="Export BOM / Netlist / SPICE / JSON"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            {exportOpen && (
              <div
                className="absolute right-0 mt-1.5 w-48 rounded-lg border p-1 z-50 text-[11.5px]"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-float)' }}
              >
                <button onClick={() => { triggerDownload(`${slug}.jax.json`, serializeProject(getProjectDoc()), 'application/json'); setExportOpen(false) }} className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[var(--bg-hover)]">
                  Save Project (.json)
                </button>
                <button onClick={() => { fileInputRef.current?.click(); setExportOpen(false) }} className="w-full flex items-center gap-1.5 text-left px-2.5 py-1.5 rounded hover:bg-[var(--bg-hover)]">
                  <Upload className="w-3 h-3" /> Import JSON
                </button>
                <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
                <button onClick={() => { triggerDownload(`${slug}-bom.csv`, exportBomCsv(components), 'text/csv'); setExportOpen(false) }} className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[var(--bg-hover)]">
                  Export BOM (.csv)
                </button>
                <button onClick={() => { triggerDownload(`${slug}.net`, exportKiCadNetlist(projectName, components, snap.netlist)); setExportOpen(false) }} className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[var(--bg-hover)]">
                  KiCad Netlist (.net)
                </button>
                <button onClick={() => { triggerDownload(`${slug}.cir`, exportSpiceDeck(projectName, components, snap.netlist)); setExportOpen(false) }} className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[var(--bg-hover)]">
                  SPICE Deck (.cir)
                </button>
              </div>
            )}
            <input ref={fileInputRef} type="file" accept=".json" onChange={handleImportJson} className="hidden" />
          </div>

          <button onClick={toggleTheme} className="btn-icon w-6 h-6" title="Toggle theme">
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
          <button onClick={toggleBottomDock} className="btn-icon w-6 h-6" data-active={bottomDockOpen} title="Toggle instrument dock">
            <PanelBottom className="w-3.5 h-3.5" />
          </button>
          <button onClick={toggleRightPanel} className="btn-icon w-6 h-6" data-active={rightPanelOpen} title="Toggle inspector panel">
            <PanelRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {hubOpen && <LandingHub onClose={() => setHubOpen(false)} />}
    </>
  )
}
