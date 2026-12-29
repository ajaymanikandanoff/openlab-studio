import React, { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Plus, Search } from 'lucide-react'
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  COMPONENT_LIBRARY,
} from '../../data/componentLibrary'
import { EXPERIMENT_TEMPLATES } from '../../data/experimentTemplates'
import type { ComponentCategory, ComponentKind } from '../../types'
import { useLabStore } from '../../store/useLabStore'
import { orchestrator } from '../../engines/orchestrator'

export const Sidebar: React.FC = () => {
  const { sidebarOpen, addComponent, loadTemplate, activeTemplateId } = useLabStore()
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<'parts' | 'labs'>('parts')
  const [expanded, setExpanded] = useState<Record<ComponentCategory, boolean>>({
    sources: true,
    passives: true,
    semiconductors: true,
    mcus: true,
    sensors: true,
    electromechanical: false,
    logic: false,
  })

  const filteredByCategory = useMemo(() => {
    const q = query.trim().toLowerCase()
    const map = new Map<ComponentCategory, typeof COMPONENT_LIBRARY>()
    for (const cat of CATEGORY_ORDER) {
      const items = COMPONENT_LIBRARY.filter(
        (c) =>
          c.category === cat &&
          (!q ||
            c.name.toLowerCase().includes(q) ||
            c.shortName.toLowerCase().includes(q) ||
            c.description.toLowerCase().includes(q)),
      )
      if (items.length > 0) map.set(cat, items)
    }
    return map
  }, [query])

  if (!sidebarOpen) return null

  const toggleCat = (cat: ComponentCategory) => {
    setExpanded((prev) => ({ ...prev, [cat]: !prev[cat] }))
  }

  const handleDragStart = (e: React.DragEvent, kind: ComponentKind) => {
    e.dataTransfer.setData('application/openlab-component', kind)
    e.dataTransfer.effectAllowed = 'copy'
  }

  return (
    <aside
      className="w-60 shrink-0 flex flex-col border-r overflow-hidden select-none"
      style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
    >
      {/* Switcher */}
      <div className="flex border-b p-1.5 gap-1" style={{ borderColor: 'var(--border-subtle)' }}>
        <button
          onClick={() => setMode('parts')}
          className="flex-1 py-1 px-1.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap"
          style={{
            backgroundColor: mode === 'parts' ? 'var(--bg-elevated)' : 'transparent',
            color: mode === 'parts' ? 'var(--text-primary)' : 'var(--text-muted)',
          }}
        >
          Parts ({COMPONENT_LIBRARY.length})
        </button>
        <button
          onClick={() => setMode('labs')}
          className="flex-1 py-1 px-1.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap"
          style={{
            backgroundColor: mode === 'labs' ? 'var(--bg-elevated)' : 'transparent',
            color: mode === 'labs' ? 'var(--text-primary)' : 'var(--text-muted)',
          }}
        >
          Labs ({EXPERIMENT_TEMPLATES.length})
        </button>
      </div>

      {mode === 'parts' ? (
        <>
          <div className="p-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <div
              className="flex items-center gap-1.5 px-2 py-1 rounded-md border"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)' }}
            >
              <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search parts (LED, R, Uno…)"
                className="w-full bg-transparent text-[12px] focus:outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-1.5 py-1.5 space-y-1">
            {CATEGORY_ORDER.map((cat) => {
              const items = filteredByCategory.get(cat)
              if (!items) return null
              const isOpen = query.trim().length > 0 || expanded[cat]
              return (
                <div key={cat}>
                  <button
                    onClick={() => toggleCat(cat)}
                    className="w-full flex items-center justify-between px-1.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider rounded hover:bg-[var(--bg-hover)]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span className="flex items-center gap-1">
                      {isOpen ? (
                        <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronRight className="w-3 h-3" />
                      )}
                      {CATEGORY_LABELS[cat]}
                    </span>
                    <span className="font-mono-num">{items.length}</span>
                  </button>
                  {isOpen && (
                    <div className="mt-0.5 space-y-0.5 pl-1">
                      {(query.trim() ? items : items.slice(0, 35)).map((def) => (
                        <div
                          key={def.kind}
                          draggable
                          onDragStart={(e) => handleDragStart(e, def.kind)}
                          onClick={() => addComponent(def.kind)}
                          className="group flex items-center justify-between gap-2 px-2 py-1.5 rounded-md cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
                          title={`${def.description} — Click or drag onto canvas`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="font-mono-num text-[10px] px-1 py-0.2 rounded border shrink-0"
                                style={{
                                  borderColor: 'var(--border)',
                                  backgroundColor: 'var(--bg-input)',
                                  color: 'var(--accent)',
                                }}
                              >
                                {def.shortName}
                              </span>
                              <span className="text-[12px] truncate" style={{ color: 'var(--text-primary)' }}>
                                {def.name}
                              </span>
                            </div>
                          </div>
                          <Plus
                            className="w-3.5 h-3.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                            style={{ color: 'var(--text-muted)' }}
                          />
                        </div>
                      ))}
                      {!query.trim() && items.length > 35 && (
                        <div className="px-2 py-1 text-[10.5px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                          +{items.length - 35} more — search to filter
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
            {filteredByCategory.size === 0 && (
              <div className="px-3 py-6 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
                No components match “{query}”.
              </div>
            )}
          </div>
          <div
            className="px-2.5 py-1.5 border-t text-[10.5px]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            Click or drag onto canvas · Press <kbd className="font-mono-num px-1 rounded border" style={{ borderColor: 'var(--border)' }}>R</kbd> to rotate
          </div>
        </>
      ) : (
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {EXPERIMENT_TEMPLATES.map((tpl) => {
            const active = activeTemplateId === tpl.id
            return (
              <button
                key={tpl.id}
                onClick={() => {
                  loadTemplate(tpl)
                  orchestrator.reset()
                }}
                className="w-full text-left p-2 rounded-md border transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11.5px] font-medium" style={{ color: 'var(--text-primary)' }}>
                    {tpl.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="text-[10px] font-mono-num px-1 rounded" style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                    {tpl.category}
                  </span>
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {tpl.difficulty}
                  </span>
                </div>
                <p className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--text-muted)' }}>
                  {tpl.description}
                </p>
              </button>
            )
          })}
        </div>
      )}
    </aside>
  )
}
