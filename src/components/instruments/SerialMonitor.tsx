import React, { useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import { orchestrator, type OrchestratorSnapshot } from '../../engines/orchestrator'

interface SerialMonitorProps {
  snap: OrchestratorSnapshot
}

export const SerialMonitor: React.FC<SerialMonitorProps> = ({ snap }) => {
  const [input, setInput] = useState('')
  const [baud, setBaud] = useState(9600)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'auto' })
  }, [snap.serialLogs.length])

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return
    orchestrator.sendSerialRx(input)
    setInput('')
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto px-3 py-2 font-mono-num text-[11.5px] space-y-0.5" style={{ backgroundColor: 'var(--bg-input)' }}>
        {snap.serialLogs.map((entry) => (
          <div key={entry.id} className="flex gap-2">
            <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
              {entry.timeSec.toFixed(3).padStart(7, ' ')}s
            </span>
            <span
              style={{
                color:
                  entry.direction === 'sys'
                    ? 'var(--accent)'
                    : entry.direction === 'rx'
                      ? 'var(--warn)'
                      : 'var(--ok)',
              }}
            >
              {entry.text}
            </span>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={handleSend}
        className="flex items-center gap-2 px-2.5 py-1.5 border-t"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder='Send UART command (try "ping" or "status")…'
          className="flex-1 px-2 py-1 rounded border font-mono-num text-[11.5px] focus:outline-none focus:border-[var(--accent)]"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
        />
        <select
          value={baud}
          onChange={(e) => setBaud(Number(e.target.value))}
          className="px-1.5 py-1 rounded border font-mono-num text-[11px]"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
        >
          <option value={9600}>9600 baud</option>
          <option value={115200}>115200 baud</option>
        </select>
        <button
          type="submit"
          className="flex items-center gap-1 px-2.5 py-1 rounded text-[11.5px] font-medium"
          style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
        >
          <Send className="w-3 h-3" /> Send
        </button>
      </form>
    </div>
  )
}
