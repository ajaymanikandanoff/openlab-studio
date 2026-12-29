import React, { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { AlertTriangle, Play, Plus, Square, Trash2 } from 'lucide-react'
import type { DhJoint } from '../../types'
import { computeForwardKinematics, DEFAULT_6DOF_DH } from '../../engines/robotics/dhMatrix'
import { solvePositionIk } from '../../engines/robotics/jacobianIk'

export const IndustrialArmScene: React.FC = () => {
  const mountRef = useRef<HTMLDivElement>(null)
  const [joints, setJoints] = useState<DhJoint[]>(() => DEFAULT_6DOF_DH.map((j) => ({ ...j })))
  const [ikTarget, setIkTarget] = useState<[number, number, number]>([0.38, 0.12, 0.42])
  const [ikStatus, setIkStatus] = useState<{ errMm: number; singular: boolean } | null>(null)
  const [waypoints, setWaypoints] = useState<number[][]>([
    [0, 35, -30, 0, 45, 0],
    [60, 20, -45, 0, 60, 0],
    [-60, 45, -20, 0, 30, 0],
  ])
  const [playing, setPlaying] = useState(false)
  const [showEnvelope, setShowEnvelope] = useState(true)

  const fk = useMemo(() => computeForwardKinematics(joints), [joints])
  const fkRef = useRef(fk)
  const targetRef = useRef(ikTarget)
  const envRef = useRef(showEnvelope)

  useEffect(() => { fkRef.current = fk }, [fk])
  useEffect(() => { targetRef.current = ikTarget }, [ikTarget])
  useEffect(() => { envRef.current = showEnvelope }, [showEnvelope])

  // Waypoint linear interpolation sequencer
  useEffect(() => {
    if (!playing || waypoints.length < 2) return
    let segIdx = 0
    let t = 0
    const timer = window.setInterval(() => {
      t += 0.04
      if (t >= 1) {
        t = 0
        segIdx = (segIdx + 1) % waypoints.length
      }
      const a = waypoints[segIdx]
      const b = waypoints[(segIdx + 1) % waypoints.length]
      setJoints((prev) =>
        prev.map((j, i) => ({
          ...j,
          theta: a[i] + (b[i] - a[i]) * t,
        })),
      )
    }, 40)
    return () => window.clearInterval(timer)
  }, [playing, waypoints])

  // Three.js WebGL Arm Renderer
  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#0c1118')

    const camera = new THREE.PerspectiveCamera(45, container.clientWidth / Math.max(1, container.clientHeight), 0.05, 50)
    camera.position.set(1.15, 0.85, 1.15)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(container.clientWidth, container.clientHeight)
    container.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.target.set(0, 0.35, 0)

    scene.add(new THREE.HemisphereLight('#bae6fd', '#1e293b', 1.1))
    const dir = new THREE.DirectionalLight('#ffffff', 1.2)
    dir.position.set(2, 4, 3)
    scene.add(dir)

    scene.add(new THREE.GridHelper(2.4, 24, '#263345', '#19222f'))

    // Base pedestal
    const baseMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.17, 0.06, 24),
      new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.4, roughness: 0.5 }),
    )
    baseMesh.position.y = 0.03
    scene.add(baseMesh)

    // Reach envelope wireframe
    const envSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.74, 18, 12),
      new THREE.MeshBasicMaterial({ color: '#06b6d4', wireframe: true, transparent: true, opacity: 0.08 }),
    )
    envSphere.position.y = 0.24
    scene.add(envSphere)

    // Target marker sphere (IK goal)
    const targetDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 16, 16),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.5 }),
    )
    scene.add(targetDot)

    // Reusable link cylinders & joint spheres mapped from DH Z-up -> Three.js Y-up
    const jointSpheres: THREE.Mesh[] = []
    const linkMeshes: THREE.Mesh[] = []
    const jointMat = new THREE.MeshStandardMaterial({ color: '#06b6d4', metalness: 0.3, roughness: 0.4 })
    const linkMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.4, roughness: 0.35 })

    for (let i = 0; i < 7; i++) {
      const sp = new THREE.Mesh(
        new THREE.SphereGeometry(i === 6 ? 0.025 : 0.038, 16, 16),
        i === 6 ? new THREE.MeshStandardMaterial({ color: '#10b981' }) : jointMat,
      )
      scene.add(sp)
      jointSpheres.push(sp)
      if (i < 6) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1, 14), linkMat)
        scene.add(cyl)
        linkMeshes.push(cyl)
      }
    }

    const upVec = new THREE.Vector3(0, 1, 0)
    let rafId = 0
    const renderLoop = () => {
      rafId = requestAnimationFrame(renderLoop)
      const pts = fkRef.current.jointPositions.map(([x, y, z]) => new THREE.Vector3(x, z, y))
      for (let i = 0; i < pts.length && i < jointSpheres.length; i++) {
        jointSpheres[i].position.copy(pts[i])
      }
      for (let i = 0; i < pts.length - 1 && i < linkMeshes.length; i++) {
        const a = pts[i]
        const b = pts[i + 1]
        const dirVec = new THREE.Vector3().subVectors(b, a)
        const len = dirVec.length()
        const mesh = linkMeshes[i]
        if (len > 0.001) {
          mesh.visible = true
          mesh.position.copy(a).addScaledVector(dirVec, 0.5)
          mesh.scale.set(1, len, 1)
          mesh.quaternion.setFromUnitVectors(upVec, dirVec.normalize())
        } else {
          mesh.visible = false
        }
      }
      const [tx, ty, tz] = targetRef.current
      targetDot.position.set(tx, tz, ty)
      envSphere.visible = envRef.current

      controls.update()
      renderer.render(scene, camera)
    }
    rafId = requestAnimationFrame(renderLoop)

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

  const handleSolveIk = () => {
    setPlaying(false)
    const res = solvePositionIk(joints, ikTarget)
    setJoints(res.joints)
    setIkStatus({ errMm: res.positionErrorM * 1000, singular: res.nearSingularity })
  }

  return (
    <div className="flex-1 flex overflow-hidden min-h-0">
      {/* 3D Viewport */}
      <div className="flex-1 relative">
        <div ref={mountRef} className="w-full h-full" />
        {/* Live End-Effector Pose HUD */}
        <div
          className="absolute top-3 left-3 px-3 py-2 rounded-lg border font-mono-num text-[11px] space-y-0.5"
          style={{ backgroundColor: 'rgba(13, 17, 23, 0.85)', borderColor: 'var(--border)', color: '#e6edf3' }}
        >
          <div className="text-[10px] uppercase tracking-wider" style={{ color: '#22d3ee' }}>
            End-Effector Pose (FK)
          </div>
          <div>
            X: {fk.x.toFixed(3)}m · Y: {fk.y.toFixed(3)}m · Z: {fk.z.toFixed(3)}m
          </div>
          <div>
            R: {fk.rollDeg.toFixed(1)}° · P: {fk.pitchDeg.toFixed(1)}° · Y: {fk.yawDeg.toFixed(1)}°
          </div>
          {ikStatus && (
            <div className="flex items-center gap-1 pt-0.5" style={{ color: ikStatus.singular ? '#f59e0b' : '#10b981' }}>
              {ikStatus.singular && <AlertTriangle className="w-3 h-3" />}
              IK err: {ikStatus.errMm.toFixed(2)} mm {ikStatus.singular ? '(near singularity)' : ''}
            </div>
          )}
        </div>
      </div>

      {/* Right Control Rail: FK + IK + Waypoints */}
      <aside
        className="w-80 shrink-0 border-l p-3 overflow-y-auto space-y-3 text-[11.5px]"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[12.5px]">6-DOF DH Manipulator</span>
          <label className="flex items-center gap-1 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
            <input type="checkbox" checked={showEnvelope} onChange={(e) => setShowEnvelope(e.target.checked)} />
            Envelope
          </label>
        </div>

        {/* Joint FK Sliders */}
        <div className="space-y-2">
          <div className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
            Forward Kinematics (θ°)
          </div>
          {joints.map((j, idx) => (
            <div key={j.name} className="space-y-0.5">
              <div className="flex justify-between font-mono-num text-[11px]">
                <span>{j.name}</span>
                <span style={{ color: 'var(--accent)' }}>{j.theta.toFixed(1)}°</span>
              </div>
              <input
                type="range"
                className="studio-slider w-full"
                min={j.min}
                max={j.max}
                step={1}
                value={j.theta}
                onChange={(e) => {
                  setPlaying(false)
                  const val = Number(e.target.value)
                  setJoints((prev) => prev.map((x, i) => (i === idx ? { ...x, theta: val } : x)))
                }}
              />
            </div>
          ))}
        </div>

        {/* IK Target Solver */}
        <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
            Inverse Kinematics Target (m)
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
              <div key={axis}>
                <label className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{axis}</label>
                <input
                  type="number"
                  step={0.05}
                  value={ikTarget[idx]}
                  onChange={(e) => {
                    const next: [number, number, number] = [...ikTarget] as [number, number, number]
                    next[idx] = Number(e.target.value)
                    setIkTarget(next)
                  }}
                  className="w-full px-1.5 py-1 rounded border font-mono-num text-[11px]"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
              </div>
            ))}
          </div>
          <button
            onClick={handleSolveIk}
            className="w-full py-1.5 rounded font-medium text-[11.5px]"
            style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
          >
            Solve Jacobian IK
          </button>
        </div>

        {/* Waypoint Trajectory Sequencer */}
        <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
              Waypoints ({waypoints.length})
            </span>
            <div className="flex gap-1">
              <button
                onClick={() => setWaypoints((w) => [...w, joints.map((j) => Math.round(j.theta))])}
                className="btn-icon w-6 h-6"
                title="Record current pose"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setPlaying((p) => !p)}
                className="flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium"
                style={{ backgroundColor: playing ? 'var(--warn-soft)' : 'var(--ok-soft)', color: playing ? 'var(--warn)' : 'var(--ok)' }}
              >
                {playing ? <Square className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                {playing ? 'Stop' : 'Play'}
              </button>
            </div>
          </div>
          <div className="space-y-1 max-h-28 overflow-y-auto font-mono-num text-[10px]">
            {waypoints.map((wp, i) => (
              <div key={i} className="flex items-center justify-between px-2 py-1 rounded" style={{ backgroundColor: 'var(--bg-input)' }}>
                <span>WP{i + 1}: [{wp.join(', ')}]</span>
                <button
                  onClick={() => setWaypoints((prev) => prev.filter((_, idx) => idx !== i))}
                  className="btn-icon w-5 h-5"
                  style={{ color: 'var(--err)' }}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  )
}
