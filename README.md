# OpenLab Studio

A free, open-source, browser-based unified digital engineering laboratory platform combining **SPICE circuit simulation**, **embedded firmware**, **IoT MQTT telemetry**, **3D robotics**, and **PCB layout** — zero paid APIs, runs 100% locally in your browser.

## Live Status (Phases 1 & 2 Complete)

- ✅ **Phase 1 — Workbench Shell & Orchestrator**
  - Precision dark engineering & light blueprint themes (`Inter` + `JetBrains Mono`)
  - Collapsible Component Sidebar, Inspector/Firmware/AI Mentor panel, and resizable Instrument Dock
  - Unified closed-loop `SimulationOrchestrator` decoupling heavy solver ticks from React renders (~25 Hz throttled UI snapshots)
  - Zustand store with Undo/Redo (`Ctrl+Z` / `Ctrl+Y`), IndexedDB auto-persistence, and JSON project Save/Import
- ✅ **Phase 2 — Circuit Studio & MNA SPICE Engine**
  - Pure-TypeScript **Modified Nodal Analysis (MNA)** solver behind a pluggable `SpiceSolverAdapter` (ready for optional `ngspice` / `eecircuit-engine` WASM)
  - Supports DC/AC sources (sine/square/triangle), resistors (color bands + wattage), capacitors & inductors (Backward Euler companion models), potentiometers, diodes, Zeners, LEDs (current-driven glow & overcurrent warning), NPN BJTs, N-MOSFETs, LM741 op-amps, switches, logic gates, sensors (`HC-SR04`, `DHT22`, `LDR`, `NTC`), and MCUs (`Arduino Uno/Nano/Mega`, `ESP32`, `micro:bit`)
  - Dual synchronized CAD views: **Vector SVG Schematic Capture** (orthogonal Manhattan wiring, auto junctions, live node voltage tinting, zoom/pan, drag-and-drop) & **830-point Breadboard View**
  - **Virtual Instruments**: High-DPI Dual-Channel Oscilloscope (CH1/CH2 node probing, Vpp/RMS, timebase, Hold), Digital Multimeter (`DCV`/`ACV`/`mA`/`Ω`), Bidirectional UART Serial Monitor, and Diagnostics Engine with one-click fixes
  - **Exports**: CSV BOM, KiCad netlist (`.net`), SPICE deck (`.cir`), and JSON project
  - **6 Verified Lab Templates** (default landing circuit: Arduino Uno Blink + HC-SR04 + Red LED)

## Upcoming Roadmap

- 🔜 **Phase 3**: Embedded Firmware Studio (`@monaco-editor/react`, Google `blockly` → C++/Python, `avr8js` ATmega328P execution, Logic Analyzer)
- 🔜 **Phase 4**: IoT Telemetry Hub (in-browser MQTT 3.1.1 broker + 12-widget dashboard)
- 🔜 **Phase 5**: 3D Mobile Robotics (`three` + `@dimforge/rapier3d-compat`) & 6-DOF Industrial Arm (DH parameters, FK, Jacobian IK)
- 🔜 **Phase 6**: PCB Studio, 12 Lab Manuals, optional BYOK Ollama/Gemini AI Mentor, and PDF Lab Reports (`jspdf`)

## Getting Started

No `.env` keys required.

```bash
npm install
npm run dev
```

### Run Tests & Production Build

```bash
npm test
npm run build
```

## Architecture

```
src/
├── types/                  # Shared domain types across all engines
├── data/                   # 36+ component library & 6 lab templates
├── store/                  # Zustand store + Undo/Redo + IndexedDB persistence
├── engines/
│   ├── orchestrator.ts     # Unified simulation clock (Netlist → MCU → SPICE → Scope/Serial)
│   └── spice/              # Union-Find netlist, MNA solver, diagnostics, BOM/KiCad/SPICE exports
└── components/
    ├── shell/              # TopBar, Sidebar, RightPanel, BottomDock, PhasePreview
    ├── engines/            # CircuitCanvas (SVG), CircuitSymbols, BreadboardView
    └── instruments/        # Oscilloscope (Canvas), Multimeter, SerialMonitor
```

## License

MIT — 100% free and open source.
