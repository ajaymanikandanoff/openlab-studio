import { describe, expect, it } from 'vitest'
import { matchMqttTopic, VirtualMqttBroker } from '../mqttBroker'

describe('Virtual MQTT 3.1.1 Broker', () => {
  it('matches exact topics and single/multi-level wildcards', () => {
    expect(matchMqttTopic('lab/env/dht22', 'lab/env/dht22')).toBe(true)
    expect(matchMqttTopic('lab/+/dht22', 'lab/env/dht22')).toBe(true)
    expect(matchMqttTopic('lab/+/dht22', 'lab/grid/dht22')).toBe(true)
    expect(matchMqttTopic('lab/+/dht22', 'lab/a/b/dht22')).toBe(false)
    expect(matchMqttTopic('lab/#', 'lab/env/dht22')).toBe(true)
    expect(matchMqttTopic('lab/#', 'lab/home/relay1/state')).toBe(true)
    expect(matchMqttTopic('#', 'anything/at/all')).toBe(true)
    expect(matchMqttTopic('home/+/temp', 'lab/env/temp')).toBe(false)
  })

  it('delivers retained messages immediately to new subscribers', () => {
    const broker = new VirtualMqttBroker()
    broker.publish('lab/home/relay1', { state: 'ON' }, 1, true)
    const received: string[] = []
    broker.subscribe('lab/home/+', (msg) => received.push(msg.payload))
    expect(received.length).toBe(1)
    expect(received[0]).toContain('ON')
  })

  it('clears retained message when empty payload published', () => {
    const broker = new VirtualMqttBroker()
    broker.publish('lab/test/key', 'hello', 0, true)
    expect(Object.keys(broker.getRetainedMap())).toContain('lab/test/key')
    broker.publish('lab/test/key', '', 0, true)
    expect(Object.keys(broker.getRetainedMap())).not.toContain('lab/test/key')
  })
})
