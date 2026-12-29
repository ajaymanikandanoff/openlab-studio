import type { MqttMessage } from '../../types'

export type MqttSubscriber = (msg: MqttMessage) => void

/**
 * Exact MQTT 3.1.1 topic wildcard matcher supporting single-level `+` and multi-level `#`.
 */
export function matchMqttTopic(pattern: string, topic: string): boolean {
  if (pattern === topic) return true
  if (pattern === '#') return true
  const pParts = pattern.split('/')
  const tParts = topic.split('/')

  for (let i = 0; i < pParts.length; i++) {
    const p = pParts[i]
    if (p === '#') {
      // '#' must be the final token and matches zero or more remaining levels
      return i === pParts.length - 1
    }
    if (i >= tParts.length) return false
    if (p !== '+' && p !== tParts[i]) return false
  }
  return pParts.length === tParts.length
}

/**
 * Built-in in-browser MQTT 3.1.1 pub/sub message broker (no server required).
 * Also exposes an adapter hook so external WebSocket brokers (Mosquitto / EMQX) can be attached.
 */
export class VirtualMqttBroker {
  private subscribers = new Map<number, { pattern: string; cb: MqttSubscriber }>()
  private nextSubId = 1
  private retained = new Map<string, MqttMessage>()
  private history: MqttMessage[] = []
  private readonly maxHistory = 160
  private logListeners = new Set<(history: MqttMessage[], retained: Record<string, MqttMessage>) => void>()

  subscribe(pattern: string, cb: MqttSubscriber): () => void {
    const id = this.nextSubId++
    this.subscribers.set(id, { pattern, cb })
    // Deliver matching retained messages immediately on subscribe
    for (const msg of this.retained.values()) {
      if (matchMqttTopic(pattern, msg.topic)) {
        cb(msg)
      }
    }
    return () => {
      this.subscribers.delete(id)
    }
  }

  onLog(listener: (history: MqttMessage[], retained: Record<string, MqttMessage>) => void): () => void {
    this.logListeners.add(listener)
    listener(this.history.slice(), this.getRetainedMap())
    return () => {
      this.logListeners.delete(listener)
    }
  }

  publish(topic: string, payload: string | Record<string, unknown>, qos: 0 | 1 | 2 = 0, retained = false): MqttMessage {
    const msg: MqttMessage = {
      topic: topic.trim(),
      payload: typeof payload === 'string' ? payload : JSON.stringify(payload),
      qos,
      retained,
      timestamp: Date.now(),
    }
    if (retained) {
      if (msg.payload.length === 0) this.retained.delete(msg.topic)
      else this.retained.set(msg.topic, msg)
    }
    this.history.push(msg)
    if (this.history.length > this.maxHistory) {
      this.history.splice(0, this.history.length - this.maxHistory)
    }
    for (const sub of this.subscribers.values()) {
      if (matchMqttTopic(sub.pattern, msg.topic)) {
        sub.cb(msg)
      }
    }
    const retainedMap = this.getRetainedMap()
    const snapshot = this.history.slice()
    for (const listener of this.logListeners) {
      listener(snapshot, retainedMap)
    }
    return msg
  }

  getHistory(): MqttMessage[] {
    return this.history.slice()
  }

  getRetainedMap(): Record<string, MqttMessage> {
    const out: Record<string, MqttMessage> = {}
    for (const [k, v] of this.retained.entries()) out[k] = v
    return out
  }

  clearHistory(): void {
    this.history = []
    const retainedMap = this.getRetainedMap()
    for (const listener of this.logListeners) {
      listener([], retainedMap)
    }
  }
}

export const mqttBroker = new VirtualMqttBroker()
