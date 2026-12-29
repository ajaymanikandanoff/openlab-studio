import { useEffect, useState } from 'react'
import { useLabStore } from './store/useLabStore'
import { orchestrator, type OrchestratorSnapshot } from './engines/orchestrator'
import { TopBar } from './components/shell/TopBar'
import { Sidebar } from './components/shell/Sidebar'
import { RightPanel } from './components/shell/RightPanel'
import { BottomDock } from './components/shell/BottomDock'
import { CircuitCanvas } from './components/engines/CircuitCanvas'
import { BreadboardView } from './components/engines/BreadboardView'
import { Bench3DView } from './components/engines/Bench3DView'
import { CodeBlocksEditor } from './components/engines/CodeBlocksEditor'
import { IotDashboard } from './components/engines/IotDashboard'
import { Robotics3DScene } from './components/engines/Robotics3DScene'
import { IndustrialArmScene } from './components/engines/IndustrialArmScene'
import { PcbCanvas } from './components/engines/PcbCanvas'
import { LabManuals } from './components/engines/LabManuals'

export function App() {
  const {
    activeEngine,
    circuitView,
    components,
    wires,
    firmware,
    scopeCh1Pin,
    scopeCh2Pin,
    isRunning,
    simSpeed,
    undo,
    redo,
    hydrateFromStorage,
  } = useLabStore()

  const [snap, setSnap] = useState<OrchestratorSnapshot>(() => orchestrator.getSnapshot())

  // Subscribe to throttled orchestrator snapshots and start the unified loop
  useEffect(() => {
    const unsubscribe = orchestrator.subscribe(setSnap)
    void hydrateFromStorage()
    orchestrator.setRunning(isRunning)
    orchestrator.setSpeed(simSpeed)
    orchestrator.start()
    return () => {
      unsubscribe()
      orchestrator.stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep orchestrator synced whenever circuit topology, firmware params, or scope probes change
  useEffect(() => {
    orchestrator.syncCircuit(components, wires, firmware, scopeCh1Pin, scopeCh2Pin)
  }, [components, wires, firmware, scopeCh1Pin, scopeCh2Pin])

  // Global Undo / Redo shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault()
          redo()
        } else {
          e.preventDefault()
          undo()
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  const renderMainEngine = () => {
    switch (activeEngine) {
      case 'circuits':
        if (circuitView === 'breadboard') return <BreadboardView snap={snap} />
        if (circuitView === 'bench3d') return <Bench3DView snap={snap} />
        return <CircuitCanvas snap={snap} />
      case 'code':
        return <CodeBlocksEditor />
      case 'iot':
        return <IotDashboard />
      case 'robotics':
        return <Robotics3DScene />
      case 'arm':
        return <IndustrialArmScene />
      case 'pcb':
        return <PcbCanvas snap={snap} />
      case 'manuals':
        return <LabManuals snap={snap} />
    }
  }

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden">
      <TopBar snap={snap} />

      <div className="flex-1 flex overflow-hidden min-h-0">
        {activeEngine === 'circuits' && <Sidebar />}

        <main className="flex-1 flex flex-col overflow-hidden min-w-0">
          {renderMainEngine()}
          {(activeEngine === 'circuits' || activeEngine === 'code') && <BottomDock snap={snap} />}
        </main>

        {activeEngine === 'circuits' && <RightPanel snap={snap} />}
      </div>
    </div>
  )
}

export default App
