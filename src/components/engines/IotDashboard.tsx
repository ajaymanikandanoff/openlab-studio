import React, { useEffect, useState } from 'react'
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  Compass,
  Droplets,
  Gauge,
  Power,
  Radio,
  Send,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { mqttBroker, matchMqttTopic } from '../../engines/iot/mqttBroker'
import { useLabStore } from '../../store/useLabStore'
import type { MqttMessage } from '../../types'

interface TelemetryPoint {
  time: string
  temp: number
  hum: number
}

/**
 * Full 12-Widget IoT Telemetry Hub connected to the in-browser MQTT 3.1.1 broker.
 * Streams live simulated ESP32 / DHT22 / Soil / HC-SR04 data and sends closed-loop relay commands.
 */
export const IotDashboard: React.FC = () => {
  const { components, updateComponentProp, isRunning } = useLabStore()
  const [history, setHistory] = useState<MqttMessage[]>([])
  const [retained, setRetained] = useState<Record<string, MqttMessage>>({})
  const [chartData, setChartData] = useState<TelemetryPoint[]>([])
  const [temp, setTemp] = useState(26.4)
  const [hum, setHum] = useState(58)
  const [moisture, setMoisture] = useState(45)
  const [heading, setHeading] = useState(42)
  const [relay1, setRelay1] = useState(false)
  const [relay2, setRelay2] = useState(true)
  const [fanPwm, setFanPwm] = useState(65)
  const [pubTopic, setPubTopic] = useState('lab/home/relay1')
  const [pubPayload, setPubPayload] = useState('{"state":"ON"}')
  const [filter, setFilter] = useState('#')

  // Subscribe to broker packets & control commands
  useEffect(() => {
    const offLog = mqttBroker.onLog((hist, ret) => {
      setHistory(hist)
      setRetained(ret)
    })
    const offEnv = mqttBroker.subscribe('lab/env/+', (msg) => {
      try {
        const data = JSON.parse(msg.payload) as { temp?: number; humidity?: number; moisture?: number; heading?: number }
        if (typeof data.temp === 'number') setTemp(data.temp)
        if (typeof data.humidity === 'number') setHum(data.humidity)
        if (typeof data.moisture === 'number') setMoisture(data.moisture)
        if (typeof data.heading === 'number') setHeading(data.heading)
      } catch {
        // Non-JSON payload ignored by gauge parser
      }
    })
    const offRelay1 = mqttBroker.subscribe('lab/home/relay1', (msg) => {
      setRelay1(msg.payload.toUpperCase().includes('ON') || msg.payload.includes('true'))
    })
    const offRelay2 = mqttBroker.subscribe('lab/home/relay2', (msg) => {
      setRelay2(msg.payload.toUpperCase().includes('ON') || msg.payload.includes('true'))
    })
    return () => {
      offLog()
      offEnv()
      offRelay1()
      offRelay2()
    }
  }, [])

  // Periodic virtual ESP32 sensor publisher
  useEffect(() => {
    if (!isRunning) return
    const timer = window.setInterval(() => {
      const dht = components.find((c) => c.kind === 'dht22')
      const soil = components.find((c) => c.kind === 'soil_moisture')
      const baseT = dht ? Number(dht.props.temperatureC ?? 26.4) : 26.4
      const baseH = dht ? Number(dht.props.humidityPct ?? 58) : 58
      const baseM = soil ? Number(soil.props.moisturePct ?? 45) : 45
      const tVal = Number((baseT + (Math.random() - 0.5) * 0.6 - (relay2 ? 0.3 : 0)).toFixed(1))
      const hVal = Math.max(5, Math.min(99, Math.round(baseH + (Math.random() - 0.5) * 2)))
      const mVal = Math.max(0, Math.min(100, Math.round(baseM + (relay2 ? 0.2 : 0) + (Math.random() - 0.5) * 1.5)))
      const hdg = Math.round((heading + 4 + Math.random() * 2) % 360)

      mqttBroker.publish(
        'lab/env/dht22',
        { temp: tVal, humidity: hVal, moisture: mVal, heading: hdg, fanPwm },
        0,
        true,
      )

      const nowStr = new Date().toLocaleTimeString([], { minute: '2-digit', second: '2-digit' })
      setChartData((prev) => [...prev.slice(-19), { time: nowStr, temp: tVal, hum: hVal }])
    }, 1400)
    return () => window.clearInterval(timer)
  }, [components, isRunning, relay2, fanPwm, heading])

  const toggleRelay = (num: 1 | 2) => {
    const next = num === 1 ? !relay1 : !relay2
    if (num === 1) setRelay1(next)
    else setRelay2(next)
    mqttBroker.publish(`lab/home/relay${num}`, { state: next ? 'ON' : 'OFF', source: 'dashboard' }, 1, true)
    // Reflect onto any live relay/switch on the schematic
    const sw = components.find((c) => c.kind === 'switch')
    if (num === 1 && sw) {
      updateComponentProp(sw.id, 'closed', next)
    }
  }

  const handleFanChange = (val: number) => {
    setFanPwm(val)
    mqttBroker.publish('lab/home/fan/pwm', { dutyPct: val }, 0, true)
  }

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault()
    if (!pubTopic.trim()) return
    mqttBroker.publish(pubTopic, pubPayload, 0, true)
  }

  const filteredMsgs = history
    .filter((m) => matchMqttTopic(filter || '#', m.topic))
    .slice(-14)
    .reverse()

  const overTemp = temp >= 32
  const tempPct = Math.max(0, Math.min(100, ((temp + 10) / 70) * 100))

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Sub-header */}
      <div
        className="h-10 shrink-0 flex items-center justify-between gap-3 px-3 border-b"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2 text-[12px]">
          <Radio className="w-4 h-4" style={{ color: 'var(--ok)' }} />
          <span className="font-semibold">MQTT 3.1.1 Virtual Broker</span>
          <span className="font-mono-num text-[10.5px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--ok-soft)', color: 'var(--ok)' }}>
            ONLINE · {history.length} msgs
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Topic filter:</span>
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-36 px-2 py-0.5 rounded border font-mono-num text-[11px]"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          />
          <button
            onClick={() => mqttBroker.clearHistory()}
            className="btn-icon w-6 h-6"
            title="Clear packet history"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 12-Widget Grid */}
      <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 auto-rows-min">
        {/* Widget 1: Radial Gauge (Temperature) */}
        <div className="rounded-lg border p-3 flex flex-col items-center justify-between" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}>
          <div className="w-full flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span className="flex items-center gap-1"><Gauge className="w-3.5 h-3.5" /> 1 · Radial Gauge</span>
            <span className="font-mono-num">DHT22</span>
          </div>
          <svg viewBox="0 0 120 74" className="w-36 mt-1">
            <path d="M 12 62 A 48 48 0 0 1 108 62" fill="none" stroke="var(--border)" strokeWidth="10" strokeLinecap="round" />
            <path
              d="M 12 62 A 48 48 0 0 1 108 62"
              fill="none"
              stroke={overTemp ? 'var(--err)' : 'var(--accent)'}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${(tempPct / 100) * 150.8} 150.8`}
            />
            <text x="60" y="54" textAnchor="middle" fontSize="18" fontWeight="700" fontFamily="var(--font-mono)" fill="var(--text-primary)">
              {temp.toFixed(1)}°
            </text>
            <text x="60" y="68" textAnchor="middle" fontSize="9" fontFamily="var(--font-mono)" fill="var(--text-muted)">
              CELSIUS
            </text>
          </svg>
        </div>

        {/* Widget 2: KPI Sparkline (Humidity) */}
        <div className="rounded-lg border p-3 flex flex-col justify-between" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}>
          <div className="text-[11px] flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
            <span>2 · KPI Humidity</span>
            <Droplets className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          </div>
          <div className="font-mono-num text-3xl font-semibold my-1" style={{ color: 'var(--accent)' }}>
            {hum}<span className="text-sm ml-1" style={{ color: 'var(--text-muted)' }}>% RH</span>
          </div>
          <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--border)' }}>
            <div className="h-full transition-all" style={{ width: `${hum}%`, backgroundColor: 'var(--accent)' }} />
          </div>
        </div>

        {/* Widget 3 & 4: Relay Toggle Controls */}
        <div className="rounded-lg border p-3 flex flex-col justify-between gap-2" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>3 & 4 · Closed-Loop Relays</div>
          <button
            onClick={() => toggleRelay(1)}
            className="flex items-center justify-between px-3 py-2 rounded-md border text-[12px] font-medium"
            style={{
              borderColor: relay1 ? 'var(--ok)' : 'var(--border)',
              backgroundColor: relay1 ? 'var(--ok-soft)' : 'var(--bg-input)',
              color: relay1 ? 'var(--ok)' : 'var(--text-secondary)',
            }}
          >
            <span className="flex items-center gap-1.5"><Power className="w-3.5 h-3.5" /> Relay 1 (Lamp)</span>
            <span className="font-mono-num">{relay1 ? 'ON' : 'OFF'}</span>
          </button>
          <button
            onClick={() => toggleRelay(2)}
            className="flex items-center justify-between px-3 py-2 rounded-md border text-[12px] font-medium"
            style={{
              borderColor: relay2 ? 'var(--accent)' : 'var(--border)',
              backgroundColor: relay2 ? 'var(--accent-soft)' : 'var(--bg-input)',
              color: relay2 ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <span className="flex items-center gap-1.5"><Power className="w-3.5 h-3.5" /> Relay 2 (Cooling)</span>
            <span className="font-mono-num">{relay2 ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        {/* Widget 5 & 6: Slider PWM + LED Indicator */}
        <div className="rounded-lg border p-3 flex flex-col justify-between gap-2" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}>
          <div className="text-[11px] flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
            <span className="flex items-center gap-1"><SlidersHorizontal className="w-3.5 h-3.5" /> 5 · Fan PWM</span>
            <span className="font-mono-num" style={{ color: 'var(--warn)' }}>{fanPwm}%</span>
          </div>
          <input
            type="range"
            className="studio-slider w-full"
            min={0}
            max={100}
            value={fanPwm}
            onChange={(e) => handleFanChange(Number(e.target.value))}
          />
          <div className="pt-2 border-t flex items-center justify-between text-[11.5px]" style={{ borderColor: 'var(--border-subtle)' }}>
            <span style={{ color: 'var(--text-muted)' }}>6 · Node Status LED</span>
            <span className="flex items-center gap-1.5 font-mono-num" style={{ color: 'var(--ok)' }}>
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: isRunning ? 'var(--ok)' : 'var(--warn)' }} />
              {isRunning ? 'ONLINE' : 'PAUSED'}
            </span>
          </div>
        </div>

        {/* Widget 7: Live Recharts Line Chart (spans 2 cols) */}
        <div className="md:col-span-2 rounded-lg border p-3" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}>
          <div className="text-[11px] font-medium mb-2 flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
            <span>7 · Live Telemetry Chart (Temp °C / Humidity %)</span>
            <span className="font-mono-num">lab/env/dht22</span>
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#6e7887' }} />
                <YAxis tick={{ fontSize: 10, fill: '#6e7887' }} width={32} />
                <Tooltip contentStyle={{ backgroundColor: '#131820', borderColor: '#2a3340', fontSize: 11 }} />
                <Line type="monotone" dataKey="temp" stroke="#22d3ee" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="hum" stroke="#10b981" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Widget 8: Alert Banner + Widget 9: Compass + Widget 10: Tank Level */}
        <div className="rounded-lg border p-3 flex flex-col justify-between gap-2.5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}>
          <div
            className="px-2.5 py-1.5 rounded border text-[11px] flex items-center gap-1.5"
            style={{
              borderColor: overTemp ? 'var(--err)' : 'var(--ok)',
              backgroundColor: overTemp ? 'var(--err-soft)' : 'var(--ok-soft)',
              color: overTemp ? 'var(--err)' : 'var(--ok)',
            }}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>8 · {overTemp ? 'Over-temp alert (≥32°C)' : 'Thermal nominal'}</span>
          </div>
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
              <Compass className="w-3.5 h-3.5" /> 9 · Heading
            </span>
            <span className="font-mono-num font-semibold">{heading}° NE</span>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span style={{ color: 'var(--text-muted)' }}>10 · Soil Moisture Tank</span>
              <span className="font-mono-num font-semibold" style={{ color: 'var(--ok)' }}>{moisture}%</span>
            </div>
            <div className="h-3 rounded overflow-hidden border" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-input)' }}>
              <div className="h-full transition-all" style={{ width: `${moisture}%`, backgroundColor: 'var(--ok)' }} />
            </div>
          </div>
        </div>

        {/* Widget 11: Retained Topics Value Table */}
        <div className="rounded-lg border p-3 flex flex-col gap-1.5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>11 · Retained Topic Table</div>
          <div className="text-[10.5px] font-mono-num space-y-1 max-h-36 overflow-y-auto">
            {Object.values(retained).length === 0 && (
              <div style={{ color: 'var(--text-muted)' }}>Waiting for retained messages…</div>
            )}
            {Object.values(retained).map((m) => (
              <div key={m.topic} className="flex justify-between gap-2 px-1.5 py-1 rounded" style={{ backgroundColor: 'var(--bg-input)' }}>
                <span className="truncate" style={{ color: 'var(--accent)' }}>{m.topic}</span>
                <span className="truncate max-w-[90px]" style={{ color: 'var(--text-secondary)' }}>{m.payload}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Widget 12: Live JSON Packet Inspector + Manual Publisher */}
        <div className="md:col-span-2 lg:col-span-4 rounded-lg border p-3 space-y-2" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border)' }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              12 · JSON Packet Log & Manual MQTT Publisher
            </span>
            <form onSubmit={handlePublish} className="flex items-center gap-1.5">
              <input
                value={pubTopic}
                onChange={(e) => setPubTopic(e.target.value)}
                placeholder="Topic"
                className="w-36 px-2 py-1 rounded border font-mono-num text-[11px]"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
              <input
                value={pubPayload}
                onChange={(e) => setPubPayload(e.target.value)}
                placeholder="JSON payload"
                className="w-44 px-2 py-1 rounded border font-mono-num text-[11px]"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
              <button
                type="submit"
                className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium"
                style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
              >
                <Send className="w-3 h-3" /> Publish
              </button>
            </form>
          </div>
          <div className="font-mono-num text-[11px] space-y-1 max-h-36 overflow-y-auto p-2 rounded border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
            {filteredMsgs.map((m, i) => (
              <div key={`${m.timestamp}-${i}`} className="flex gap-2">
                <span style={{ color: 'var(--text-muted)' }}>
                  {new Date(m.timestamp).toLocaleTimeString()}
                </span>
                <span style={{ color: 'var(--accent)' }}>{m.topic}</span>
                <span style={{ color: 'var(--ok)' }}>QoS{m.qos}</span>
                <span className="truncate" style={{ color: 'var(--text-primary)' }}>{m.payload}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
