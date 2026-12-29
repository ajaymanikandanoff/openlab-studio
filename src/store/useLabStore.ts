import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import type {
  BottomDockTab,
  CircuitViewMode,
  ComponentKind,
  EngineTab,
  FirmwareConfig,
  LabTemplate,
  PlacedComponent,
  ProjectDoc,
  RightPanelTab,
  ThemeMode,
  Wire,
  WireEndpoint,
} from '../types'
import { getComponentDef } from '../data/componentLibrary'
import { EXPERIMENT_TEMPLATES } from '../data/experimentTemplates'

const STORAGE_KEY = 'openlab-studio:active-project:v1'

interface HistoryEntry {
  components: PlacedComponent[]
  wires: Wire[]
}

export interface LabStoreState {
  // Project metadata
  projectName: string
  activeTemplateId: string | null
  theme: ThemeMode

  // Layout
  activeEngine: EngineTab
  circuitView: CircuitViewMode
  rightTab: RightPanelTab
  bottomTab: BottomDockTab
  sidebarOpen: boolean
  rightPanelOpen: boolean
  bottomDockOpen: boolean
  bottomDockHeight: number

  // Circuit data
  components: PlacedComponent[]
  wires: Wire[]
  firmware: FirmwareConfig

  // Selection & wiring state
  selectedComponentId: string | null
  selectedWireId: string | null
  pendingWireFrom: WireEndpoint | null

  // Simulation controls
  isRunning: boolean
  simSpeed: number

  // Instrument probes
  scopeCh1Pin: WireEndpoint | null
  scopeCh2Pin: WireEndpoint | null
  scopeTimebaseMs: number
  scopeVoltsDiv: number
  scopeFrozen: boolean
  multimeterPos: WireEndpoint | null
  multimeterNeg: WireEndpoint | null
  multimeterMode: 'DCV' | 'ACV' | 'CURR' | 'RES'

  // Undo / redo stacks
  historyPast: HistoryEntry[]
  historyFuture: HistoryEntry[]

  // Actions
  setProjectName: (name: string) => void
  toggleTheme: () => void
  setActiveEngine: (tab: EngineTab) => void
  setCircuitView: (mode: CircuitViewMode) => void
  setRightTab: (tab: RightPanelTab) => void
  setBottomTab: (tab: BottomDockTab) => void
  toggleSidebar: () => void
  toggleRightPanel: () => void
  toggleBottomDock: () => void
  setBottomDockHeight: (h: number) => void

  setRunning: (running: boolean) => void
  setSimSpeed: (speed: number) => void

  selectComponent: (id: string | null) => void
  selectWire: (id: string | null) => void
  setPendingWireFrom: (ep: WireEndpoint | null) => void

  addComponent: (kind: ComponentKind, x?: number, y?: number) => string
  moveComponent: (id: string, x: number, y: number, commitHistory?: boolean) => void
  rotateComponent: (id: string) => void
  updateComponentProp: (id: string, key: string, value: number | string | boolean) => void
  deleteComponent: (id: string) => void

  addWire: (from: WireEndpoint, to: WireEndpoint, color?: string) => void
  deleteWire: (id: string) => void

  updateFirmware: (patch: Partial<FirmwareConfig>) => void

  setScopeCh1Pin: (ep: WireEndpoint | null) => void
  setScopeCh2Pin: (ep: WireEndpoint | null) => void
  setScopeTimebaseMs: (ms: number) => void
  setScopeVoltsDiv: (v: number) => void
  setScopeFrozen: (frozen: boolean) => void
  setMultimeterPos: (ep: WireEndpoint | null) => void
  setMultimeterNeg: (ep: WireEndpoint | null) => void
  setMultimeterMode: (mode: 'DCV' | 'ACV' | 'CURR' | 'RES') => void

  loadTemplate: (template: LabTemplate) => void
  importProject: (doc: ProjectDoc) => void
  getProjectDoc: () => ProjectDoc
  applyQuickFix: (action: 'add_gnd' | 'add_led_resistor' | 'open_inspector', componentId?: string) => void

  undo: () => void
  redo: () => void
  hydrateFromStorage: () => Promise<void>
}

const defaultTemplate = EXPERIMENT_TEMPLATES[0]

let persistTimer: number | null = null
function schedulePersist(getDoc: () => ProjectDoc): void {
  if (persistTimer !== null) window.clearTimeout(persistTimer)
  persistTimer = window.setTimeout(() => {
    const doc = getDoc()
    idbSet(STORAGE_KEY, doc).catch(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(doc))
      } catch {
        // Ignore storage quota errors
      }
    })
  }, 400)
}

function nextLabel(prefix: string, existing: PlacedComponent[]): string {
  const used = new Set(existing.map((c) => c.label))
  let idx = 1
  while (used.has(`${prefix}${idx}`)) idx++
  return `${prefix}${idx}`
}

function pushHistory(state: LabStoreState): { historyPast: HistoryEntry[]; historyFuture: HistoryEntry[] } {
  const entry: HistoryEntry = {
    components: structuredClone(state.components),
    wires: structuredClone(state.wires),
  }
  return {
    historyPast: [...state.historyPast.slice(-29), entry],
    historyFuture: [],
  }
}

export const useLabStore = create<LabStoreState>((set, get) => ({
  projectName: defaultTemplate.name,
  activeTemplateId: defaultTemplate.id,
  theme: 'dark',

  activeEngine: 'circuits',
  circuitView: 'schematic',
  rightTab: 'inspector',
  bottomTab: 'oscilloscope',
  sidebarOpen: true,
  rightPanelOpen: true,
  bottomDockOpen: true,
  bottomDockHeight: 225,

  components: structuredClone(defaultTemplate.components),
  wires: structuredClone(defaultTemplate.wires),
  firmware: structuredClone(defaultTemplate.firmware),

  selectedComponentId: 'led1',
  selectedWireId: null,
  pendingWireFrom: null,

  isRunning: true,
  simSpeed: 1.0,

  scopeCh1Pin: defaultTemplate.scopeCh1Pin ?? null,
  scopeCh2Pin: defaultTemplate.scopeCh2Pin ?? null,
  scopeTimebaseMs: defaultTemplate.recommendedTimebaseMs ?? 250,
  scopeVoltsDiv: 2,
  scopeFrozen: false,
  multimeterPos: defaultTemplate.multimeterPos ?? null,
  multimeterNeg: defaultTemplate.multimeterNeg ?? null,
  multimeterMode: 'DCV',

  historyPast: [],
  historyFuture: [],

  setProjectName: (name) => {
    set({ projectName: name })
    schedulePersist(get().getProjectDoc)
  },

  toggleTheme: () => {
    set((s) => {
      const next: ThemeMode = s.theme === 'dark' ? 'light' : 'dark'
      document.documentElement.classList.toggle('dark', next === 'dark')
      return { theme: next }
    })
  },

  setActiveEngine: (tab) => set({ activeEngine: tab }),
  setCircuitView: (mode) => set({ circuitView: mode }),
  setRightTab: (tab) => set({ rightTab: tab, rightPanelOpen: true }),
  setBottomTab: (tab) => set({ bottomTab: tab, bottomDockOpen: true }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),
  toggleBottomDock: () => set((s) => ({ bottomDockOpen: !s.bottomDockOpen })),
  setBottomDockHeight: (h) => set({ bottomDockHeight: Math.max(140, Math.min(460, h)) }),

  setRunning: (running) => set({ isRunning: running }),
  setSimSpeed: (speed) => set({ simSpeed: speed }),

  selectComponent: (id) =>
    set({ selectedComponentId: id, selectedWireId: null, ...(id ? { rightTab: 'inspector' } : {}) }),
  selectWire: (id) => set({ selectedWireId: id, selectedComponentId: null }),
  setPendingWireFrom: (ep) => set({ pendingWireFrom: ep }),

  addComponent: (kind, x, y) => {
    const def = getComponentDef(kind)
    const id = `${kind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`
    set((s) => {
      const offset = (s.components.length % 6) * 1.5
      const comp: PlacedComponent = {
        id,
        kind,
        label: nextLabel(def.prefix, s.components),
        x: x ?? Math.round(14 + offset),
        y: y ?? Math.round(10 + offset),
        rotation: 0,
        props: { ...def.defaultProps },
      }
      return {
        ...pushHistory(s),
        components: [...s.components, comp],
        selectedComponentId: id,
        selectedWireId: null,
        rightTab: 'inspector',
      }
    })
    schedulePersist(get().getProjectDoc)
    return id
  },

  moveComponent: (id, x, y, commitHistory = false) => {
    set((s) => ({
      ...(commitHistory ? pushHistory(s) : {}),
      components: s.components.map((c) => (c.id === id ? { ...c, x, y } : c)),
    }))
    if (commitHistory) schedulePersist(get().getProjectDoc)
  },

  rotateComponent: (id) => {
    set((s) => ({
      ...pushHistory(s),
      components: s.components.map((c) =>
        c.id === id ? { ...c, rotation: (((c.rotation + 90) % 360) as 0 | 90 | 180 | 270) } : c,
      ),
    }))
    schedulePersist(get().getProjectDoc)
  },

  updateComponentProp: (id, key, value) => {
    set((s) => ({
      components: s.components.map((c) =>
        c.id === id ? { ...c, props: { ...c.props, [key]: value } } : c,
      ),
    }))
    schedulePersist(get().getProjectDoc)
  },

  deleteComponent: (id) => {
    set((s) => ({
      ...pushHistory(s),
      components: s.components.filter((c) => c.id !== id),
      wires: s.wires.filter((w) => w.from.componentId !== id && w.to.componentId !== id),
      selectedComponentId: s.selectedComponentId === id ? null : s.selectedComponentId,
      pendingWireFrom:
        s.pendingWireFrom?.componentId === id ? null : s.pendingWireFrom,
    }))
    schedulePersist(get().getProjectDoc)
  },

  addWire: (from, to, color) => {
    if (from.componentId === to.componentId && from.pinId === to.pinId) return
    set((s) => {
      const exists = s.wires.some(
        (w) =>
          (w.from.componentId === from.componentId &&
            w.from.pinId === from.pinId &&
            w.to.componentId === to.componentId &&
            w.to.pinId === to.pinId) ||
          (w.to.componentId === from.componentId &&
            w.to.pinId === from.pinId &&
            w.from.componentId === to.componentId &&
            w.from.pinId === to.pinId),
      )
      if (exists) return { pendingWireFrom: null }
      const id = `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`
      return {
        ...pushHistory(s),
        wires: [...s.wires, { id, from, to, color }],
        pendingWireFrom: null,
        selectedWireId: id,
        selectedComponentId: null,
      }
    })
    schedulePersist(get().getProjectDoc)
  },

  deleteWire: (id) => {
    set((s) => ({
      ...pushHistory(s),
      wires: s.wires.filter((w) => w.id !== id),
      selectedWireId: s.selectedWireId === id ? null : s.selectedWireId,
    }))
    schedulePersist(get().getProjectDoc)
  },

  updateFirmware: (patch) => {
    set((s) => ({ firmware: { ...s.firmware, ...patch } }))
    schedulePersist(get().getProjectDoc)
  },

  setScopeCh1Pin: (ep) => set({ scopeCh1Pin: ep }),
  setScopeCh2Pin: (ep) => set({ scopeCh2Pin: ep }),
  setScopeTimebaseMs: (ms) => set({ scopeTimebaseMs: ms }),
  setScopeVoltsDiv: (v) => set({ scopeVoltsDiv: v }),
  setScopeFrozen: (frozen) => set({ scopeFrozen: frozen }),
  setMultimeterPos: (ep) => set({ multimeterPos: ep }),
  setMultimeterNeg: (ep) => set({ multimeterNeg: ep }),
  setMultimeterMode: (mode) => set({ multimeterMode: mode }),

  loadTemplate: (template) => {
    set((s) => ({
      ...pushHistory(s),
      projectName: template.name,
      activeTemplateId: template.id,
      components: structuredClone(template.components),
      wires: structuredClone(template.wires),
      firmware: structuredClone(template.firmware),
      scopeCh1Pin: template.scopeCh1Pin ?? null,
      scopeCh2Pin: template.scopeCh2Pin ?? null,
      scopeTimebaseMs: template.recommendedTimebaseMs ?? 50,
      multimeterPos: template.multimeterPos ?? null,
      multimeterNeg: template.multimeterNeg ?? null,
      selectedComponentId: null,
      selectedWireId: null,
      pendingWireFrom: null,
      activeEngine: 'circuits',
    }))
    schedulePersist(get().getProjectDoc)
  },

  importProject: (doc) => {
    set((s) => ({
      ...pushHistory(s),
      projectName: doc.name || 'Imported Project',
      activeTemplateId: null,
      components: structuredClone(doc.components ?? []),
      wires: structuredClone(doc.wires ?? []),
      firmware: doc.firmware ?? s.firmware,
      scopeCh1Pin: doc.scopeCh1Pin ?? null,
      scopeCh2Pin: doc.scopeCh2Pin ?? null,
      multimeterPos: doc.multimeterPos ?? null,
      multimeterNeg: doc.multimeterNeg ?? null,
      selectedComponentId: null,
      selectedWireId: null,
      pendingWireFrom: null,
    }))
    schedulePersist(get().getProjectDoc)
  },

  getProjectDoc: () => {
    const s = get()
    return {
      version: '1.0',
      name: s.projectName,
      updatedAt: new Date().toISOString(),
      components: s.components,
      wires: s.wires,
      firmware: s.firmware,
      scopeCh1Pin: s.scopeCh1Pin,
      scopeCh2Pin: s.scopeCh2Pin,
      multimeterPos: s.multimeterPos,
      multimeterNeg: s.multimeterNeg,
    }
  },

  applyQuickFix: (action, componentId) => {
    if (action === 'add_gnd') {
      get().addComponent('gnd', 10, 18)
    } else if (action === 'add_led_resistor' && componentId) {
      const led = get().components.find((c) => c.id === componentId)
      const rId = get().addComponent('resistor', led ? led.x - 6 : 12, led ? led.y : 10)
      get().updateComponentProp(rId, 'resistance', 220)
    } else if (action === 'open_inspector' && componentId) {
      set({ selectedComponentId: componentId, rightTab: 'inspector', rightPanelOpen: true })
    }
  },

  undo: () => {
    set((s) => {
      if (s.historyPast.length === 0) return s
      const prev = s.historyPast[s.historyPast.length - 1]
      return {
        historyPast: s.historyPast.slice(0, -1),
        historyFuture: [
          { components: structuredClone(s.components), wires: structuredClone(s.wires) },
          ...s.historyFuture.slice(0, 29),
        ],
        components: prev.components,
        wires: prev.wires,
      }
    })
  },

  redo: () => {
    set((s) => {
      if (s.historyFuture.length === 0) return s
      const next = s.historyFuture[0]
      return {
        historyFuture: s.historyFuture.slice(1),
        historyPast: [
          ...s.historyPast.slice(-29),
          { components: structuredClone(s.components), wires: structuredClone(s.wires) },
        ],
        components: next.components,
        wires: next.wires,
      }
    })
  },

  hydrateFromStorage: async () => {
    try {
      const saved = await idbGet<ProjectDoc>(STORAGE_KEY)
      if (saved && Array.isArray(saved.components) && saved.components.length > 0) {
        get().importProject(saved)
      }
    } catch {
      // Fallback safely to default live template
    }
  },
}))
