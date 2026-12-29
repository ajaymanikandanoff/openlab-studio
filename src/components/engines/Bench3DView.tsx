import React, { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Box, Cpu, Waypoints } from 'lucide-react'
import { useLabStore } from '../../store/useLabStore'
import type { OrchestratorSnapshot } from '../../engines/orchestrator'

interface Bench3DViewProps {
  snap: OrchestratorSnapshot
}

/**
 * Interactive Three.js 3D Circuit Bench inside JaX Studio Circuits.
 * Mirrors live MNA SPICE LED current, Arduino D13 built-in L LED, and HC-SR04 target distance.
 */
export const Bench3DView: React.FC<Bench3DViewProps> = ({ snap }) => {
  const { components, circuitView, setCircuitView, updateComponentProp } = useLabStore()
  const mountRef = useRef<HTMLDivElement>(null)

  const led = components.find((c) => c.kind === 'led')
  const uno = components.find((c) => c.kind.startsWith('arduino') || c.kind === 'esp32' || c.kind === 'microbit')
  const hcsr04 = components.find((c) => c.kind === 'hcsr04')

  const liveRef = useRef({
    ledBright: 0,
    ledColor: '#ef4444',
    d13Hi: false,
    distCm: 42,
    hasSr04: Boolean(hcsr04),
  })

  useEffect(() => {
    const ledTel = led ? snap.sim.componentTelemetry[led.id] : undefined
    const d13Hi = uno
      ? (snap.sim.componentTelemetry[uno.id]?.pinVoltages?.D13 ??
          snap.sim.componentTelemetry[uno.id]?.pinVoltages?.GPIO2 ??
          0) > 2.5
      : false
    liveRef.current = {
      ledBright: ledTel?.brightness ?? 0,
      ledColor: String(led?.props.color ?? '#ef4444'),
      d13Hi,
      distCm: Number(hcsr04?.props.distanceCm ?? 42),
      hasSr04: Boolean(hcsr04),
    }
  }, [snap, led, uno, hcsr04])

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#0c1118')
    scene.fog = new THREE.Fog('#0c1118', 12, 26)

    const camera = new THREE.PerspectiveCamera(42, container.clientWidth / Math.max(1, container.clientHeight), 0.1, 60)
    camera.position.set(3.2, 4.4, 5.4)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(container.clientWidth, container.clientHeight)
    renderer.shadowMap.enabled = true
    container.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.target.set(0.2, 0.25, 0)
    controls.maxPolarAngle = Math.PI / 2.05

    // Lighting
    scene.add(new THREE.HemisphereLight('#bae6fd', '#0f172a', 1.0))
    const key = new THREE.DirectionalLight('#ffffff', 1.3)
    key.position.set(4, 8, 5)
    key.castShadow = true
    scene.add(key)

    // Anti-static lab bench mat
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(8.5, 0.12, 5.2),
      new THREE.MeshStandardMaterial({ color: '#141c27', roughness: 0.85 }),
    )
    mat.position.y = -0.06
    mat.receiveShadow = true
    scene.add(mat)

    // Subtle bench grid overlay
    const grid = new THREE.GridHelper(8.4, 28, '#233042', '#1a2330')
    grid.position.y = 0.005
    scene.add(grid)

    // ===================== 3D Arduino Uno R3 =====================
    const unoGroup = new THREE.Group()
    unoGroup.position.set(-1.9, 0.06, 0)
    const pcb = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.08, 2.8),
      new THREE.MeshStandardMaterial({ color: '#0d4e5f', roughness: 0.45, metalness: 0.15 }),
    )
    pcb.castShadow = true
    pcb.receiveShadow = true
    unoGroup.add(pcb)

    // Silver USB-B port
    const usb = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.36, 0.62),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.75, roughness: 0.25 }),
    )
    usb.position.set(-0.45, 0.22, -1.18)
    usb.castShadow = true
    unoGroup.add(usb)

    // DC barrel jack
    const barrel = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.32, 0.55),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.6 }),
    )
    barrel.position.set(0.55, 0.2, -1.15)
    unoGroup.add(barrel)

    // ATmega328P DIP-28 chip
    const mcu = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.12, 1.35),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4 }),
    )
    mcu.position.set(0.28, 0.1, 0.35)
    unoGroup.add(mcu)

    // Pin header strips
    const headerMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 })
    const hRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 1.85), headerMat)
    hRight.position.set(0.86, 0.15, 0.1)
    const hLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 1.45), headerMat)
    hLeft.position.set(-0.86, 0.15, 0.25)
    unoGroup.add(hRight, hLeft)

    // Onboard L LED
    const onboardLedMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 0.05,
    })
    const onboardLed = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.08), onboardLedMat)
    onboardLed.position.set(0.5, 0.07, -0.45)
    unoGroup.add(onboardLed)
    scene.add(unoGroup)

    // ===================== 3D 830-Point Breadboard =====================
    const bbGroup = new THREE.Group()
    bbGroup.position.set(1.35, 0.14, 0)
    const bbBody = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.26, 2.2),
      new THREE.MeshStandardMaterial({ color: '#e6e3da', roughness: 0.65 }),
    )
    bbBody.castShadow = true
    bbBody.receiveShadow = true
    bbGroup.add(bbBody)

    // Power rail stripes
    const railRed = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.01, 0.04), new THREE.MeshBasicMaterial({ color: '#dc2626' }))
    railRed.position.set(0, 0.135, -0.92)
    const railBlue = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.01, 0.04), new THREE.MeshBasicMaterial({ color: '#2563eb' }))
    railBlue.position.set(0, 0.135, -0.78)
    const railRed2 = railRed.clone()
    railRed2.position.z = 0.78
    const railBlue2 = railBlue.clone()
    railBlue2.position.z = 0.92
    // Center trench
    const trench = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.02, 0.14), new THREE.MeshStandardMaterial({ color: '#cfc9bc' }))
    trench.position.set(0, 0.13, 0)
    bbGroup.add(railRed, railBlue, railRed2, railBlue2, trench)

    // 3D Axial Resistor (220Ω color bands)
    const resGroup = new THREE.Group()
    resGroup.position.set(-0.55, 0.28, -0.35)
    const resBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.52, 16),
      new THREE.MeshStandardMaterial({ color: '#d4b483', roughness: 0.45 }),
    )
    resBody.rotation.z = Math.PI / 2
    resGroup.add(resBody)
    const bandColors = ['#dc2626', '#dc2626', '#78350f', '#d97706']
    bandColors.forEach((col, i) => {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.083, 0.083, 0.055, 16),
        new THREE.MeshBasicMaterial({ color: col }),
      )
      band.rotation.z = Math.PI / 2
      band.position.x = -0.15 + i * 0.1
      resGroup.add(band)
    })
    bbGroup.add(resGroup)

    // 3D 5mm LED dome with real SPICE glow point light
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 0.05,
      transparent: true,
      opacity: 0.9,
      roughness: 0.15,
    })
    const ledBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.28, 20), ledMat)
    ledBody.position.set(0.35, 0.4, -0.35)
    const ledDome = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14), ledMat)
    ledDome.position.set(0.35, 0.54, -0.35)
    const ledLight = new THREE.PointLight('#ef4444', 0, 3.2)
    ledLight.position.set(0.35, 0.72, -0.35)
    bbGroup.add(ledBody, ledDome, ledLight)

    // 3D HC-SR04 Ultrasonic module
    const srGroup = new THREE.Group()
    srGroup.position.set(0.95, 0.52, 0.35)
    const srPcb = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.52, 0.08),
      new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.4 }),
    )
    srGroup.add(srPcb)
    const cylGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.26, 20)
    const cylMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.7, roughness: 0.25 })
    const tx = new THREE.Mesh(cylGeo, cylMat)
    tx.rotation.x = Math.PI / 2
    tx.position.set(-0.3, 0, 0.14)
    const rx = tx.clone()
    rx.position.x = 0.3
    srGroup.add(tx, rx)

    // Sonar wave ring animated based on target distance
    const ringMat = new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    const waveRing = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.18, 24), ringMat)
    waveRing.position.set(0, 0, 0.35)
    srGroup.add(waveRing)
    bbGroup.add(srGroup)

    scene.add(bbGroup)

    // ===================== Curved 3D Jumper Wires =====================
    const addJumper = (pts: [number, number, number][], color: string) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 24, 0.028, 8, false),
        new THREE.MeshStandardMaterial({ color, roughness: 0.4 }),
      )
      tube.castShadow = true
      scene.add(tube)
    }

    addJumper([[-1.04, 0.32, -0.55], [-0.4, 0.95, -0.45], [0.45, 0.28, -0.35]], '#10b981') // D13 -> R1
    addJumper([[1.7, 0.28, -0.35], [1.95, 0.65, -0.65], [2.1, 0.28, -0.82]], '#1e293b') // LED K -> GND
    addJumper([[-1.04, 0.32, 0.25], [0.2, 0.85, 0.65], [2.0, 0.28, 0.35]], '#38bdf8') // D9 -> TRIG
    addJumper([[-1.04, 0.32, 0.05], [0.2, 0.72, 0.45], [2.2, 0.28, 0.35]], '#fb923c') // D10 -> ECHO
    addJumper([[-2.76, 0.32, 0.0], [-2.76, 0.75, 1.35], [0.1, 0.35, 0.92]], '#ef4444') // 5V rail

    let rafId = 0
    const clock = new THREE.Clock()

    const animate = () => {
      rafId = requestAnimationFrame(animate)
      const t = clock.getElapsedTime()
      const live = liveRef.current

      // Drive real LED brightness & color from MNA solver
      ledMat.color.set(live.ledColor)
      ledMat.emissive.set(live.ledColor)
      ledMat.emissiveIntensity = live.ledBright * 2.2
      ledLight.color.set(live.ledColor)
      ledLight.intensity = live.ledBright * 3.0
      onboardLedMat.emissiveIntensity = live.d13Hi ? 2.5 : 0.05

      // Drive sonar wave ring from HC-SR04 target distance
      srGroup.visible = live.hasSr04
      if (live.hasSr04) {
        const reach = Math.min(2.2, Math.max(0.4, live.distCm / 60))
        const p = (t * 1.4) % 1
        waveRing.position.z = 0.28 + p * reach
        const sc = 1 + p * 1.8
        waveRing.scale.set(sc, sc, 1)
        ringMat.opacity = (1 - p) * 0.55
      }

      controls.update()
      renderer.render(scene, camera)
    }
    rafId = requestAnimationFrame(animate)

    const onResize = () => {
      if (!container) return
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight)
      camera.updateProjectionMatrix()
      renderer.setSize(container.clientWidth, container.clientHeight)
    }
    window.addEventListener('resize', onResize)

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', onResize)
      controls.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  return (
    <div className="relative flex-1 overflow-hidden">
      <div ref={mountRef} className="w-full h-full" />

      {/* Floating 3-way View Switcher */}
      <div
        className="absolute top-3 left-3 flex items-center gap-0.5 p-0.5 rounded-lg border z-20"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-float)' }}
      >
        {(
          [
            ['schematic', 'Schematic', Waypoints],
            ['breadboard', 'Breadboard', Cpu],
            ['bench3d', '3D Bench', Box],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setCircuitView(id)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors"
            style={{
              backgroundColor: circuitView === id ? 'var(--accent-soft)' : 'transparent',
              color: circuitView === id ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* Live HC-SR04 slider overlay */}
      {hcsr04 && (
        <div
          className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-3 px-4 py-1.5 rounded-full border z-20"
          style={{ backgroundColor: 'rgba(19, 24, 32, 0.9)', borderColor: 'var(--border)', color: '#e6edf3' }}
        >
          <span className="text-[11px] font-medium whitespace-nowrap">HC-SR04 Target</span>
          <input
            type="range"
            className="studio-slider w-32"
            min={2}
            max={400}
            value={Number(hcsr04.props.distanceCm ?? 42)}
            onChange={(e) => updateComponentProp(hcsr04.id, 'distanceCm', Number(e.target.value))}
          />
          <span className="font-mono-num text-[11px] w-12 text-right" style={{ color: '#22d3ee' }}>
            {hcsr04.props.distanceCm ?? 42} cm
          </span>
        </div>
      )}

      <div
        className="absolute bottom-3 right-3 px-2.5 py-1 rounded border font-mono-num text-[10.5px]"
        style={{ backgroundColor: 'rgba(19, 24, 32, 0.85)', borderColor: 'var(--border)', color: '#9aa5b4' }}
      >
        3D bench · drag to orbit · scroll to zoom
      </div>
    </div>
  )
}
