import React, { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { PidController } from '../../engines/robotics/pidController'
import { mqttBroker } from '../../engines/iot/mqttBroker'

type ArenaMode = 'line' | 'maze' | 'warehouse' | 'smarthome'

export const Robotics3DScene: React.FC = () => {
  const mountRef = useRef<HTMLDivElement>(null)
  const [arena, setArena] = useState<ArenaMode>('line')
  const [running, setRunning] = useState(true)
  const [kp, setKp] = useState(1.6)
  const [ki, setKi] = useState(0.05)
  const [kd, setKd] = useState(0.35)
  const [noiseEnabled, setNoiseEnabled] = useState(true)
  const [camMode, setCamMode] = useState<'orbit' | 'top' | 'follow'>('orbit')
  const [telemetry, setTelemetry] = useState({ speed: 0, distCm: 120, heading: 0, irBits: '00100' })

  const stateRef = useRef({
    arena: 'line' as ArenaMode,
    running: true,
    kp: 1.6,
    ki: 0.05,
    kd: 0.35,
    noiseEnabled: true,
    camMode: 'orbit' as 'orbit' | 'top' | 'follow',
    roverX: 0,
    roverZ: -3,
    roverTheta: 0,
    angleParam: 0,
    resetFlag: false,
    smartLightOn: false,
  })

  useEffect(() => {
    stateRef.current.arena = arena
    stateRef.current.running = running
    stateRef.current.kp = kp
    stateRef.current.ki = ki
    stateRef.current.kd = kd
    stateRef.current.noiseEnabled = noiseEnabled
    stateRef.current.camMode = camMode
  }, [arena, running, kp, ki, kd, noiseEnabled, camMode])

  useEffect(() => {
    const off = mqttBroker.subscribe('lab/home/relay1', (msg) => {
      stateRef.current.smartLightOn = msg.payload.toUpperCase().includes('ON') || msg.payload.includes('true')
    })
    return off
  }, [])

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#0c1118')
    scene.fog = new THREE.Fog('#0c1118', 14, 28)

    const camera = new THREE.PerspectiveCamera(48, container.clientWidth / Math.max(1, container.clientHeight), 0.1, 100)
    camera.position.set(6.5, 6.2, 7.5)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(container.clientWidth, container.clientHeight)
    renderer.shadowMap.enabled = true
    container.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.maxPolarAngle = Math.PI / 2.1

    // Lighting
    const hemi = new THREE.HemisphereLight('#a5f3fc', '#1e293b', 0.9)
    scene.add(hemi)
    const dir = new THREE.DirectionalLight('#ffffff', 1.2)
    dir.position.set(6, 10, 5)
    dir.castShadow = true
    scene.add(dir)

    // Grid Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ color: '#141b24', roughness: 0.9 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    scene.add(floor)
    const grid = new THREE.GridHelper(24, 24, '#243041', '#1a2230')
    scene.add(grid)

    // Arena groups
    const arenaGroup = new THREE.Group()
    scene.add(arenaGroup)

    const buildArena = (mode: ArenaMode) => {
      while (arenaGroup.children.length > 0) {
        arenaGroup.remove(arenaGroup.children[0])
      }
      if (mode === 'line') {
        // Curved PID oval line track
        const pts: THREE.Vector3[] = []
        for (let i = 0; i <= 128; i++) {
          const t = (i / 128) * Math.PI * 2
          const x = Math.cos(t) * 3.8 + Math.sin(t * 2) * 0.45
          const z = Math.sin(t) * 2.8
          pts.push(new THREE.Vector3(x, 0.015, z))
        }
        const curve = new THREE.CatmullRomCurve3(pts, true)
        const trackGeo = new THREE.TubeGeometry(curve, 160, 0.14, 6, true)
        const trackMat = new THREE.MeshStandardMaterial({ color: '#06b6d4', roughness: 0.4 })
        const track = new THREE.Mesh(trackGeo, trackMat)
        track.scale.y = 0.08
        arenaGroup.add(track)
      } else if (mode === 'maze') {
        const wallMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 })
        const walls: [number, number, number, number][] = [
          [0, -4.5, 9, 0.25],
          [0, 4.5, 9, 0.25],
          [-4.5, 0, 0.25, 9],
          [4.5, 0, 0.25, 9],
          [-1.5, -1.2, 0.25, 4.5],
          [1.8, 1.5, 0.25, 4.5],
          [0.2, 0.5, 2.8, 0.25],
        ]
        walls.forEach(([x, z, w, d]) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, d), wallMat)
          m.position.set(x, 0.45, z)
          m.castShadow = true
          m.receiveShadow = true
          arenaGroup.add(m)
        })
      } else if (mode === 'warehouse') {
        const rackMat = new THREE.MeshStandardMaterial({ color: '#475569' })
        const boxMat = new THREE.MeshStandardMaterial({ color: '#d97706' })
        for (const rx of [-3, 0, 3]) {
          for (const rz of [-2.5, 2.5]) {
            const rack = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 2.4), rackMat)
            rack.position.set(rx, 1.0, rz)
            rack.castShadow = true
            arenaGroup.add(rack)
            const crate = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.5, 0.65), boxMat)
            crate.position.set(rx, 2.25, rz)
            arenaGroup.add(crate)
          }
        }
      } else {
        // Smart home scene
        const wallMat = new THREE.MeshStandardMaterial({ color: '#1e293b', transparent: true, opacity: 0.85 })
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(7, 2.2, 0.2), wallMat)
        backWall.position.set(0, 1.1, -3)
        arenaGroup.add(backWall)
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.2, 6), wallMat)
        sideWall.position.set(-3.5, 1.1, 0)
        arenaGroup.add(sideWall)
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 16, 16),
          new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.1 }),
        )
        bulb.name = 'smartBulb'
        bulb.position.set(0, 2.1, 0)
        arenaGroup.add(bulb)
      }
    }

    let currentArena = stateRef.current.arena
    buildArena(currentArena)

    // Differential Drive Rover Model
    const rover = new THREE.Group()
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.22, 1.0),
      new THREE.MeshStandardMaterial({ color: '#0f3d4c', metalness: 0.3, roughness: 0.4 }),
    )
    chassis.position.y = 0.22
    chassis.castShadow = true
    rover.add(chassis)

    const wheelGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.09, 16)
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#1f2937' })
    const leftWheel = new THREE.Mesh(wheelGeo, wheelMat)
    leftWheel.rotation.z = Math.PI / 2
    leftWheel.position.set(-0.43, 0.16, 0)
    const rightWheel = new THREE.Mesh(wheelGeo, wheelMat)
    rightWheel.rotation.z = Math.PI / 2
    rightWheel.position.set(0.43, 0.16, 0)
    rover.add(leftWheel, rightWheel)

    // Ultrasonic sensor ray beam
    const rayGeo = new THREE.ConeGeometry(0.22, 1.8, 12, 1, true)
    const rayMat = new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.2, side: THREE.DoubleSide })
    const rayCone = new THREE.Mesh(rayGeo, rayMat)
    rayCone.rotation.x = -Math.PI / 2
    rayCone.position.set(0, 0.28, 1.38)
    rover.add(rayCone)

    // 5-channel IR bar at front
    const irMat = new THREE.MeshBasicMaterial({ color: '#10b981' })
    for (let i = -2; i <= 2; i++) {
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.06), irMat)
      dot.position.set(i * 0.11, 0.12, 0.46)
      rover.add(dot)
    }

    scene.add(rover)

    const pid = new PidController()
    let lastTime = performance.now()
    let uiEmit = 0
    let rafId = 0

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate)
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000))
      lastTime = now

      const st = stateRef.current
      if (st.arena !== currentArena) {
        currentArena = st.arena
        buildArena(currentArena)
        st.angleParam = 0
        st.roverX = 0
        st.roverZ = 0
        st.roverTheta = 0
        pid.reset()
      }
      if (st.resetFlag) {
        st.resetFlag = false
        st.angleParam = 0
        st.roverX = 0
        st.roverZ = 0
        st.roverTheta = 0
        pid.reset()
      }

      pid.kp = st.kp
      pid.ki = st.ki
      pid.kd = st.kd

      let speed = 0
      let distCm = 140
      let irBits = '00100'

      if (st.running) {
        if (currentArena === 'line') {
          st.angleParam += dt * 0.55
          const tx = Math.cos(st.angleParam) * 3.8 + Math.sin(st.angleParam * 2) * 0.45
          const tz = Math.sin(st.angleParam) * 2.8
          const nextT = st.angleParam + 0.05
          const nx = Math.cos(nextT) * 3.8 + Math.sin(nextT * 2) * 0.45
          const nz = Math.sin(nextT) * 2.8
          const desiredTheta = Math.atan2(nx - tx, nz - tz)
          const err = Math.sin(desiredTheta - st.roverTheta)
          const corr = pid.update(err, dt)
          st.roverTheta += corr * dt * 2.8
          st.roverX += (tx - st.roverX) * 0.14
          st.roverZ += (tz - st.roverZ) * 0.14
          speed = 0.85
          irBits = Math.abs(err) < 0.08 ? '00100' : err > 0 ? '00010' : '01000'
          distCm = 210
        } else if (currentArena === 'maze' || currentArena === 'warehouse') {
          st.angleParam += dt * 0.5
          st.roverX = Math.sin(st.angleParam) * 2.0
          st.roverZ = Math.cos(st.angleParam * 0.7) * 2.2
          st.roverTheta = st.angleParam + Math.PI / 2
          speed = 0.62
          distCm = 35 + Math.round(Math.abs(Math.sin(st.angleParam * 1.8)) * 120)
          irBits = '00000'
        } else {
          // Smart home light synced to MQTT Relay 1
          const bulb = arenaGroup.getObjectByName('smartBulb') as THREE.Mesh | undefined
          if (bulb) {
            const mat = bulb.material as THREE.MeshStandardMaterial
            mat.emissiveIntensity = st.smartLightOn ? 2.0 : 0.1
          }
          speed = 0
          distCm = 88
        }
        leftWheel.rotation.x += speed * dt * 5
        rightWheel.rotation.x += speed * dt * 5
      }

      if (st.noiseEnabled) {
        distCm = Math.max(2, Math.round(distCm * (1 + (Math.random() - 0.5) * 0.04)))
      }

      rover.position.set(st.roverX, 0, st.roverZ)
      rover.rotation.y = st.roverTheta
      rover.visible = currentArena !== 'smarthome'

      if (st.camMode === 'top') {
        camera.position.lerp(new THREE.Vector3(0, 12.5, 0.2), 0.08)
        controls.target.lerp(new THREE.Vector3(0, 0, 0), 0.08)
      } else if (st.camMode === 'follow' && rover.visible) {
        camera.position.lerp(new THREE.Vector3(st.roverX - 3.2, 3.2, st.roverZ - 3.2), 0.08)
        controls.target.lerp(new THREE.Vector3(st.roverX, 0.2, st.roverZ), 0.12)
      }

      controls.update()
      renderer.render(scene, camera)

      if (now - uiEmit > 160) {
        uiEmit = now
        setTelemetry({
          speed,
          distCm,
          heading: Math.round(((st.roverTheta * 180) / Math.PI + 360) % 360),
          irBits,
        })
      }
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
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div
        className="h-10 shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 border-b text-[11.5px]"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-1">
          {(
            [
              ['line', 'PID Line Follower'],
              ['maze', 'Obstacle Maze'],
              ['warehouse', 'Warehouse AGV'],
              ['smarthome', 'Smart Home (MQTT)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setArena(id)}
              className="px-2.5 py-1 rounded font-medium transition-colors"
              style={{
                backgroundColor: arena === id ? 'var(--accent-soft)' : 'transparent',
                color: arena === id ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          {(['orbit', 'top', 'follow'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setCamMode(m)}
              className="px-2 py-0.5 rounded border text-[10.5px] uppercase font-mono-num"
              style={{
                borderColor: camMode === m ? 'var(--accent)' : 'var(--border)',
                color: camMode === m ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              {m}
            </button>
          ))}
          <button
            onClick={() => setRunning((r) => !r)}
            className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium"
            style={{ backgroundColor: running ? 'var(--ok-soft)' : 'var(--warn-soft)', color: running ? 'var(--ok)' : 'var(--warn)' }}
          >
            {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {running ? 'Pause' : 'Play'}
          </button>
          <button
            onClick={() => { stateRef.current.resetFlag = true }}
            className="btn-icon w-7 h-7"
            title="Reset rover"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Viewport + PID Controls */}
      <div className="flex-1 flex overflow-hidden relative min-h-0">
        <div ref={mountRef} className="flex-1 h-full" />

        {/* Floating HUD */}
        <div
          className="absolute top-3 left-3 px-3 py-2 rounded-lg border font-mono-num text-[11px] space-y-0.5"
          style={{ backgroundColor: 'rgba(13, 17, 23, 0.85)', borderColor: 'var(--border)', color: '#e6edf3' }}
        >
          <div>Speed: {telemetry.speed.toFixed(2)} m/s</div>
          <div>Sonar: {telemetry.distCm} cm</div>
          <div>Heading: {telemetry.heading}°</div>
          <div>IR-5: {telemetry.irBits}</div>
        </div>

        {/* Side Tuning Rail */}
        <aside
          className="w-56 shrink-0 border-l p-3 space-y-3 overflow-y-auto text-[11.5px]"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
        >
          <div className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            PID Controller Gains
          </div>
          {[
            ['Kp (Proportional)', kp, setKp, 0, 5, 0.1],
            ['Ki (Integral)', ki, setKi, 0, 1, 0.02],
            ['Kd (Derivative)', kd, setKd, 0, 2, 0.05],
          ].map(([label, val, setter, min, max, step]) => (
            <div key={String(label)} className="space-y-1">
              <div className="flex justify-between">
                <span style={{ color: 'var(--text-secondary)' }}>{String(label)}</span>
                <span className="font-mono-num" style={{ color: 'var(--accent)' }}>{Number(val).toFixed(2)}</span>
              </div>
              <input
                type="range"
                className="studio-slider w-full"
                min={Number(min)}
                max={Number(max)}
                step={Number(step)}
                value={Number(val)}
                onChange={(e) => (setter as (v: number) => void)(Number(e.target.value))}
              />
            </div>
          ))}
          <label className="flex items-center justify-between pt-2 border-t cursor-pointer" style={{ borderColor: 'var(--border-subtle)' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Sensor Noise (±2%)</span>
            <input type="checkbox" checked={noiseEnabled} onChange={(e) => setNoiseEnabled(e.target.checked)} />
          </label>
          <div className="text-[10.5px] leading-snug pt-2 border-t" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
            Drag to orbit · Scroll to zoom. In <strong>Smart Home</strong> mode, toggle Relay 1 in the IoT Telemetry tab to switch the room lamp!
          </div>
        </aside>
      </div>
    </div>
  )
}
