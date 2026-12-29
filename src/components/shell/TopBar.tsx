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

interface TopBarProps {
  snap: OrchestratorSnapshot
}

const ENGINE_TABS: { id: EngineTab; label: string; icon: React.ComponentType<{ className?: string }>; ready?: boolean }[] = [
  { id: 'circuits', label: 'Circuits', icon: Activity, ready: true },
  { id: 'code', label: 'Code', icon: FileCode2, ready: true },
  { id: 'iot', label: 'IoT', icon: Radio, ready: true },
  { id: 'robotics', label: 'Robotics', icon: Bot, ready: true },
  { id: 'arm', label: '6-DOF Arm', icon: Cpu, ready: true },
  { id: 'pcb', label: 'PCB', icon: LayoutGrid, ready: true },
  { id: 'manuals', label: 'Manuals', icon: FlaskConical, ready: true },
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
      alert('Invalid OpenLab JSON project file.')
    } finally {
      e.target.value = ''
    }
  }

  const hasError = snap.diagnostics.some((d) => d.severity === 'error')
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'project'

  return (
    <header
      className="h-12 shrink-0 flex items-center justify-between gap-2 px-2.5 border-b select-none"
      style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
    >
      {/* Left: Brand & Editable Project Name */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={toggleSidebar}
          className="btn-icon w-7 h-7"
          data-active={sidebarOpen}
          title="Toggle component sidebar"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 pr-2 border-r" style={{ borderColor: 'var(--border)' }}>
          <div
            className="w-6 h-6 rounded flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Box className="w-3.5 h-3.5" />
          </div>
          <span className="font-semibold text-[13px] tracking-tight hidden sm:inline">OpenLab</span>
        </div>

        <input
          type="text"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          aria-label="Project name"
          className="bg-transparent border border-transparent hover:border-[var(--border)] focus:border-[var(--accent)] focus:outline-none rounded px-1.5 py-0.5 text-[12px] font-medium truncate w-32 lg:w-44"
          style={{ color: 'var(--text-primary)' }}
        />
      </div>

      {/* Center: Engine Tabs */}
      <nav className="hidden xl:flex items-center gap-0.5 rounded-md p-0.5 border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
        {ENGINE_TABS.map((tab) => {
          const Icon = tab.icon
          const active = activeEngine === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveEngine(tab.id)}
              className="flex items-center gap-1.5 px-2 py-1 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                color: active ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.ready && (
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--ok)' }}
                  title="Live in Phase 1–2"
                />
              )}
            </button>
          )
        })}
      </nav>

      {/* Right: Simulation controls + Telemetry + Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Simulation Transport */}
        <div
          className="flex items-center gap-0.5 px-1 py-0.5 rounded-md border"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)' }}
        >
          <button
            onClick={handleToggleRun}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11.5px] font-medium transition-colors"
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
            <StepForward className="w-3.5 h-3.5" />
          </button>
          <button onClick={handleReset} className="btn-icon w-6 h-6" title="Reset simulation">
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <select
            value={simSpeed}
            onChange={(e) => handleSpeedChange(Number(e.target.value))}
            aria-label="Simulation speed"
            className="bg-transparent text-[11px] font-mono-num px-1 py-0.5 rounded focus:outline-none cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <option value={0.1}>0.1x</option>
            <option value={0.25}>0.25x</option>
            <option value={0.5}>0.5x</option>
            <option value={1}>1.0x</option>
            <option value={2}>2.0x</option>
            <option value={5}>5.0x</option>
          </select>
        </div>

        {/* Live Latency + Status Badge */}
        <div
          className="hidden md:flex items-center gap-1.5 px-2 py-1 rounded-md border font-mono-num text-[11px]"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
          title="Real MNA solver step latency & render FPS"
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{
              backgroundColor: hasError ? 'var(--err)' : isRunning ? 'var(--ok)' : 'var(--warn)',
            }}
          />
          <span>{snap.stepLatencyMs.toFixed(2)} ms</span>
          <span style={{ color: 'var(--text-muted)' }}>·</span>
          <span>{snap.fps} FPS</span>
        </div>

        {/* Undo / Redo */}
        <div className="hidden lg:flex items-center gap-0.5">
          <button
            onClick={undo}
            disabled={historyPast.length === 0}
            className="btn-icon w-7 h-7"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={redo}
            disabled={historyFuture.length === 0}
            className="btn-icon w-7 h-7"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Templates dropdown */}
        <div className="relative">
          <button
            onClick={() => {
              setTemplatesOpen((o) => !o)
              setExportOpen(false)
            }}
            className="px-2 py-1 rounded-md border text-[11.5px] font-medium hover:bg-[var(--bg-hover)] transition-colors"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
          >
            Templates
          </button>
          {templatesOpen && (
            <div
              className="absolute right-0 mt-1.5 w-80 rounded-lg border p-1.5 z-50"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border)',
                boxShadow: 'var(--shadow-float)',
              }}
            >
              <div className="px-2 py-1 text-[10.5px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
                Verified Lab Circuits
              </div>
              {EXPERIMENT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => {
                    loadTemplate(tpl)
                    orchestrator.reset()
                    setTemplatesOpen(false)
                  }}
                  className="w-full text-left px-2 py-1.5 rounded-md hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium" style={{ color: 'var(--text-primary)' }}>
                      {tpl.name}
                    </span>
                    <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
                      {tpl.category}
                    </span>
                  </div>
                  <div className="text-[11px] line-clamp-1 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {tpl.description}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Export / Import */}
        <div className="relative">
          <button
            onClick={() => {
              setExportOpen((o) => !o)
              setTemplatesOpen(false)
            }}
            className="btn-icon w-7 h-7"
            title="Export BOM / Netlist / SPICE / JSON"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          {exportOpen && (
            <div
              className="absolute right-0 mt-1.5 w-52 rounded-lg border p-1 z-50 text-[12px]"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border)',
                boxShadow: 'var(--shadow-float)',
              }}
            >
              <button
                onClick={() => {
                  triggerDownload(`${slug}.openlab.json`, serializeProject(getProjectDoc()), 'application/json')
                  setExportOpen(false)
                }}
                className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[var(--bg-hover)]"
              >
                Save Project (.json)
              </button>
              <button
                onClick={() => {
                  fileInputRef.current?.click()
                  setExportOpen(false)
                }}
                className="w-full flex items-center gap-1.5 text-left px-2.5 py-1.5 rounded hover:bg-[var(--bg-hover)]"
              >
                <Upload className="w-3 h-3" /> Import Project (.json)
              </button>
              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
              <button
                onClick={() => {
                  triggerDownload(`${slug}-bom.csv`, exportBomCsv(components), 'text/csv')
                  setExportOpen(false)
                }}
                className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[var(--bg-hover)]"
              >
                Export BOM (.csv)
              </button>
              <button
                onClick={() => {
                  triggerDownload(`${slug}.net`, exportKiCadNetlist(projectName, components, snap.netlist))
                  setExportOpen(false)
                }}
                className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[var(--bg-hover)]"
              >
                Export KiCad Netlist (.net)
              </button>
              <button
                onClick={() => {
                  triggerDownload(`${slug}.cir`, exportSpiceDeck(projectName, components, snap.netlist))
                  setExportOpen(false)
                }}
                className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[var(--bg-hover)]"
              >
                Export SPICE Deck (.cir)
              </button>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImportJson}
            className="hidden"
          />
        </div>

        <button onClick={toggleTheme} className="btn-icon w-7 h-7" title="Toggle dark/blueprint theme">
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <button
          onClick={toggleBottomDock}
          className="btn-icon w-7 h-7"
          data-active={bottomDockOpen}
          title="Toggle instrument dock"
        >
          <PanelBottom className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={toggleRightPanel}
          className="btn-icon w-7 h-7"
          data-active={rightPanelOpen}
          title="Toggle inspector panel"
        >
          <PanelRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  )
}
