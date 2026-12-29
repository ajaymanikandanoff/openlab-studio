import React, { useEffect, useRef, useState } from 'react'
import Editor from '@monaco-editor/react'
import * as Blockly from 'blockly'
import { Blocks, CheckCircle2, Code2, Play, Zap } from 'lucide-react'
import { useLabStore } from '../../store/useLabStore'
import {
  DEFAULT_BLOCKLY_STATE,
  OPENLAB_TOOLBOX,
  registerOpenLabBlocks,
  workspaceToCode,
} from '../../engines/mcu/blocklyConfig'
import { extractFirmwareParams } from '../../engines/mcu/avrBridge'
import { orchestrator } from '../../engines/orchestrator'

export const CodeBlocksEditor: React.FC = () => {
  const { firmware, updateFirmware, theme, setRunning } = useLabStore()
  const [viewMode, setViewMode] = useState<'split' | 'blocks' | 'code'>('split')
  const [flashStatus, setFlashStatus] = useState<string>('Synced · Ready to flash')
  const blocklyDivRef = useRef<HTMLDivElement>(null)
  const wsRef = useRef<Blockly.WorkspaceSvg | null>(null)
  const langRef = useRef(firmware.language)

  useEffect(() => {
    langRef.current = firmware.language
  }, [firmware.language])

  useEffect(() => {
    if (viewMode === 'code') return
    if (!blocklyDivRef.current) return
    registerOpenLabBlocks()

    const ws = Blockly.inject(blocklyDivRef.current, {
      toolbox: OPENLAB_TOOLBOX,
      grid: { spacing: 20, length: 3, colour: theme === 'dark' ? '#253041' : '#cbd5e1', snap: true },
      zoom: { controls: true, wheel: true, startScale: 0.9, maxScale: 1.8, minScale: 0.5 },
      trashcan: true,
      theme: theme === 'dark' ? Blockly.Themes.Classic : Blockly.Themes.Classic,
    })
    wsRef.current = ws
    Blockly.serialization.workspaces.load(DEFAULT_BLOCKLY_STATE, ws)

    const onChange = () => {
      const code = workspaceToCode(ws, langRef.current)
      updateFirmware({ code })
    }
    ws.addChangeListener(onChange)

    const onResize = () => Blockly.svgResize(ws)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      ws.removeChangeListener(onChange)
      ws.dispose()
      wsRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, theme])

  const handleLangSwitch = (lang: 'cpp' | 'python') => {
    updateFirmware({ language: lang })
    if (wsRef.current) {
      updateFirmware({ language: lang, code: workspaceToCode(wsRef.current, lang) })
    }
  }

  const handleFlash = () => {
    const params = extractFirmwareParams(firmware.code)
    updateFirmware({
      ...(params.blinkPeriodMs !== undefined ? { blinkPeriodMs: params.blinkPeriodMs } : {}),
      ...(params.pwmDutyPct !== undefined ? { pwmDutyPct: params.pwmDutyPct } : {}),
    })
    setRunning(true)
    orchestrator.setRunning(true)
    orchestrator.sendSerialRx(`flash: ${firmware.language.toUpperCase()} (${params.blinkPeriodMs ?? firmware.blinkPeriodMs}ms, PWM ${params.pwmDutyPct ?? firmware.pwmDutyPct}%)`)
    setFlashStatus(
      `Flashed to virtual ATmega328P (${params.blinkPeriodMs ?? firmware.blinkPeriodMs} ms · PWM ${params.pwmDutyPct ?? firmware.pwmDutyPct}%)`,
    )
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Studio Sub-toolbar */}
      <div
        className="h-10 shrink-0 flex items-center justify-between gap-2 px-3 border-b"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-0.5 p-0.5 rounded border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
            {(
              [
                ['split', 'Split', Blocks],
                ['blocks', 'Blocks', Blocks],
                ['code', 'Monaco IDE', Code2],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setViewMode(id)}
                className="flex items-center gap-1 px-2 py-0.5 rounded text-[11.5px] font-medium"
                style={{
                  backgroundColor: viewMode === id ? 'var(--accent-soft)' : 'transparent',
                  color: viewMode === id ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-3 h-3" /> {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-0.5 p-0.5 rounded border ml-2" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
            <button
              onClick={() => handleLangSwitch('cpp')}
              className="px-2 py-0.5 rounded font-mono-num text-[11px] font-medium"
              style={{
                backgroundColor: firmware.language === 'cpp' ? 'var(--bg-elevated)' : 'transparent',
                color: firmware.language === 'cpp' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              Arduino C++
            </button>
            <button
              onClick={() => handleLangSwitch('python')}
              className="px-2 py-0.5 rounded font-mono-num text-[11px] font-medium"
              style={{
                backgroundColor: firmware.language === 'python' ? 'var(--bg-elevated)' : 'transparent',
                color: firmware.language === 'python' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              MicroPython
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-mono-num" style={{ color: 'var(--ok)' }}>
            <CheckCircle2 className="w-3 h-3" /> {flashStatus}
          </span>
          <button
            onClick={handleFlash}
            className="flex items-center gap-1.5 px-3 py-1 rounded text-[11.5px] font-medium"
            style={{ backgroundColor: 'var(--ok)', color: '#fff' }}
          >
            <Play className="w-3 h-3" /> Flash & Run
          </button>
        </div>
      </div>

      {/* Main Split Area */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {viewMode !== 'code' && (
          <div
            className={`${viewMode === 'split' ? 'w-1/2 border-r' : 'w-full'} h-full relative`}
            style={{ borderColor: 'var(--border)' }}
          >
            <div ref={blocklyDivRef} className="w-full h-full" />
          </div>
        )}

        {viewMode !== 'blocks' && (
          <div className={`${viewMode === 'split' ? 'w-1/2' : 'w-full'} h-full flex flex-col`}>
            <div
              className="px-3 py-1 border-b flex items-center justify-between text-[10.5px] font-mono-num"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <span className="flex items-center gap-1">
                <Zap className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                {firmware.language === 'cpp' ? 'sketch.ino (avr8js adapter)' : 'main.py (MicroPython)'}
              </span>
              <span>
                Blink {firmware.blinkPeriodMs}ms · PWM {firmware.pwmDutyPct}%
              </span>
            </div>
            <div className="flex-1 min-h-0">
              <Editor
                height="100%"
                language={firmware.language === 'cpp' ? 'cpp' : 'python'}
                theme={theme === 'dark' ? 'vs-dark' : 'light'}
                value={firmware.code}
                onChange={(val) => updateFirmware({ code: val ?? '' })}
                options={{
                  fontSize: 12.5,
                  fontFamily: '"JetBrains Mono", monospace',
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  tabSize: 2,
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
