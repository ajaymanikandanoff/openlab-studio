# JaX Studio

**Wire it. Code it. Watch it work.**

**JaX Studio** is a free, open-source, browser-based unified digital engineering laboratory platform combining **SPICE circuit simulation + 3D Orbit Bench**, **embedded firmware (Monaco + Google Blockly + `avr8js`)**, **IoT MQTT 3.1.1 telemetry**, **3D mobile robotics**, **6-DOF industrial kinematics**, **2D PCB layout**, **AC Bode Plot**, **BYOK AI Lab Mentor**, and **12 OBE Lab Manuals with PDF export** — zero paid APIs, runs 100% locally in your browser.

## Feature Suite

- **Circuit Studio (Schematic · Breadboard · 3D Bench)**
  - Pure-TypeScript **Modified Nodal Analysis (MNA)** transient solver + complex-impedance **AC Frequency Sweep (Bode Plot)**
  - **89 virtual components** across Sources, Passives, Semiconductors, Digital Logic, Electromechanical, Sensors, MCUs, and Displays
  - Synchronized **Vector SVG Schematic**, **830-Point Breadboard**, and interactive **Three.js 3D Circuit Bench**
  - **Virtual Instruments**: Dual-Channel Oscilloscope, True-RMS Multimeter, AC Bode Plot, 4-Channel Logic Analyzer, Bidirectional UART Serial Monitor, Diagnostics Engine
  - **Exports**: CSV BOM, KiCad `.net`, SPICE `.cir`, JSON project
- **Embedded Firmware Studio**: Split **Blockly** visual blocks ↔ **Monaco IDE** (Arduino C++ / MicroPython) + `avr8js` ATmega328P bridge
- **IoT Telemetry Hub**: In-browser **MQTT 3.1.1 broker** (`+`/`#` wildcards, retained messages) + **12 interactive dashboard widgets**
- **3D Robotics Simulator**: Three.js `PID Line Follower`, `Obstacle Maze`, `Warehouse AGV`, and `Smart Home` (lamp synced live to IoT Relay 1)
- **6-DOF Industrial Arm**: Denavit-Hartenberg FK, Damped Least-Squares Jacobian IK, workspace reach envelope, and pick-and-place waypoint sequencer
- **PCB Layout Studio**: Auto-placed footprints, ratsnest airwires, `F.Cu`/`B.Cu` auto-router, DRC clearance checks, SVG/JSON export
- **12 Lab Manuals & AI Mentor**: CO1–CO6 rubric auto-check, one-click `jsPDF` lab report export, offline rule engine + optional **BYOK Ollama/OpenAI-compatible** AI Lab Mentor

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
