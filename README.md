# OpenLab Studio

A free, open-source, browser-based unified digital engineering laboratory platform combining **SPICE circuit simulation**, **embedded firmware (Monaco + Blockly + `avr8js`)**, **IoT MQTT 3.1.1 telemetry**, **3D mobile robotics**, **6-DOF industrial kinematics**, **PCB layout**, and **automated PDF lab reports** — zero paid APIs, runs 100% locally in the browser.

## All 6 Phases Complete

- ✅ **Phase 1 — Workbench Shell & Unified Orchestrator**
  - Precision dark engineering & light blueprint themes (`Inter` + `JetBrains Mono`)
  - Collapsible Component Sidebar, Inspector / Firmware / AI Mentor panel, resizable Instrument Dock
  - Unified closed-loop `SimulationOrchestrator` decoupled from React renders
  - Zustand store with Undo/Redo (`Ctrl+Z` / `Ctrl+Y`), IndexedDB auto-persistence, JSON Save/Import
- ✅ **Phase 2 — Circuit Studio & MNA SPICE Engine**
  - Pure-TypeScript **Modified Nodal Analysis (MNA)** solver (`SpiceSolverAdapter` ready for optional `ngspice` WASM)
  - 41-part component library (`R`, `C`, `L`, `POT`, `1N4148`, `Zener`, `LED`, `RGB`, `BJT`, `MOSFET`, `LM741`, logic gates, `HC-SR04`, `DHT22`, `LDR`, `NTC`, `Arduino Uno/Nano/Mega`, `ESP32`, `micro:bit`)
  - Dual synchronized CAD views: **Vector SVG Schematic Capture** (Manhattan routing, live node voltage tinting) & **830-point Breadboard View**
  - **Virtual Instruments**: Dual-Channel HTML5 Canvas Oscilloscope, Digital Multimeter (`DCV`/`ACV`/`mA`/`Ω`), Bidirectional UART Serial Monitor, Diagnostics Engine
  - **Exports**: CSV BOM, KiCad netlist (`.net`), SPICE deck (`.cir`), JSON project
- ✅ **Phase 3 — Embedded Firmware Studio**
  - Split **Google Blockly** visual blocks ↔ **Monaco IDE** (Arduino C++ & MicroPython live generation)
  - `avr8js` (MIT) cycle-accurate ATmega328P bridge + live Flash & Run sync to Circuit pins
  - 4-channel digital **Logic Analyzer** (`D13`, `D11~ PWM`, `D9 TRIG`, `D10 ECHO`)
- ✅ **Phase 4 — IoT Telemetry Hub**
  - Built-in in-browser **MQTT 3.1.1 broker** (wildcard `+`/`#` matcher, retained messages, QoS)
  - **12 interactive dashboard widgets** including radial gauge, Recharts live line chart, KPI humidity, closed-loop relay toggles, PWM slider, alert banner, compass, moisture tank, retained table, JSON packet inspector & manual publisher
- ✅ **Phase 5 — 3D Robotics & 6-DOF Industrial Arm**
  - **Three.js WebGL 2.0** 3D Mobile Robotics Simulator: PID Line Follower (`Kp`/`Ki`/`Kd`), Obstacle Maze, Warehouse AGV, Smart Home (lamp linked live to IoT MQTT Relay 1!), Orbit/Top/Follow cameras
  - **6-DOF Industrial Arm**: Denavit-Hartenberg (DH) Forward Kinematics, **Damped Least-Squares Jacobian Inverse Kinematics**, reach envelope toggle, and pick-and-place waypoint sequencer
- ✅ **Phase 6 — PCB Layout, 12 Lab Manuals & PDF Reports**
  - Interactive **2D PCB Studio**: auto-placed footprints from schematic netlist, airwire ratsnest, `F.Cu`/`B.Cu` auto-router, DRC checks, SVG/JSON export
  - **12 Lab Manuals** mapped to CO1–CO6 with live rubric checks & one-click **`jsPDF` Lab Report export**

## Getting Started

No `.env` keys required.

```bash
npm install
npm run dev
```

### Tests, Lint & Build

```bash
npm test
npm run lint
npm run build
```

## License

MIT — 100% free and open source.
