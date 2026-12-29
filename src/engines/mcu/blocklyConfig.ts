import * as Blockly from 'blockly'

let registered = false

export function registerOpenLabBlocks(): void {
  if (registered) return
  registered = true

  Blockly.defineBlocksWithJsonArray([
    {
      type: 'ol_setup_loop',
      message0: 'setup %1 %2 loop %3 %4',
      args0: [
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'SETUP' },
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'LOOP' },
      ],
      colour: '#0891b2',
      tooltip: 'Arduino / MicroPython setup and main loop structure',
    },
    {
      type: 'ol_pin_mode',
      message0: 'pinMode pin %1 mode %2',
      args0: [
        {
          type: 'field_dropdown',
          name: 'PIN',
          options: [
            ['D13', '13'],
            ['D11~', '11'],
            ['D10~', '10'],
            ['D9~', '9'],
            ['GPIO2', '2'],
          ],
        },
        {
          type: 'field_dropdown',
          name: 'MODE',
          options: [
            ['OUTPUT', 'OUTPUT'],
            ['INPUT', 'INPUT'],
            ['INPUT_PULLUP', 'INPUT_PULLUP'],
          ],
        },
      ],
      previousStatement: null,
      nextStatement: null,
      colour: '#0d9488',
    },
    {
      type: 'ol_digital_write',
      message0: 'digitalWrite pin %1 → %2',
      args0: [
        {
          type: 'field_dropdown',
          name: 'PIN',
          options: [
            ['D13', '13'],
            ['D11~', '11'],
            ['D9~', '9'],
            ['GPIO2', '2'],
          ],
        },
        {
          type: 'field_dropdown',
          name: 'STATE',
          options: [
            ['HIGH', 'HIGH'],
            ['LOW', 'LOW'],
          ],
        },
      ],
      previousStatement: null,
      nextStatement: null,
      colour: '#059669',
    },
    {
      type: 'ol_analog_write',
      message0: 'PWM analogWrite pin %1 value (0–255) %2',
      args0: [
        {
          type: 'field_dropdown',
          name: 'PIN',
          options: [
            ['D11~', '11'],
            ['D10~', '10'],
            ['D9~', '9'],
          ],
        },
        { type: 'field_number', name: 'VAL', value: 180, min: 0, max: 255 },
      ],
      previousStatement: null,
      nextStatement: null,
      colour: '#d97706',
    },
    {
      type: 'ol_delay',
      message0: 'delay %1 ms',
      args0: [{ type: 'field_number', name: 'MS', value: 500, min: 50, max: 5000 }],
      previousStatement: null,
      nextStatement: null,
      colour: '#475569',
    },
    {
      type: 'ol_serial_print',
      message0: 'Serial.println %1',
      args0: [{ type: 'field_input', name: 'TEXT', text: 'D13 toggled' }],
      previousStatement: null,
      nextStatement: null,
      colour: '#0284c7',
    },
    {
      type: 'ol_mqtt_pub',
      message0: 'MQTT publish topic %1 payload %2',
      args0: [
        { type: 'field_input', name: 'TOPIC', text: 'lab/env/dht22' },
        { type: 'field_input', name: 'PAYLOAD', text: '{"temp":26.4}' },
      ],
      previousStatement: null,
      nextStatement: null,
      colour: '#2563eb',
    },
  ])
}

export const OPENLAB_TOOLBOX = {
  kind: 'categoryToolbox',
  contents: [
    {
      kind: 'category',
      name: 'Lifecycle',
      colour: '#0891b2',
      contents: [{ kind: 'block', type: 'ol_setup_loop' }],
    },
    {
      kind: 'category',
      name: 'GPIO & PWM',
      colour: '#059669',
      contents: [
        { kind: 'block', type: 'ol_pin_mode' },
        { kind: 'block', type: 'ol_digital_write' },
        { kind: 'block', type: 'ol_analog_write' },
      ],
    },
    {
      kind: 'category',
      name: 'Timing & UART',
      colour: '#475569',
      contents: [
        { kind: 'block', type: 'ol_delay' },
        { kind: 'block', type: 'ol_serial_print' },
      ],
    },
    {
      kind: 'category',
      name: 'IoT MQTT',
      colour: '#2563eb',
      contents: [{ kind: 'block', type: 'ol_mqtt_pub' }],
    },
  ],
}

export const DEFAULT_BLOCKLY_STATE = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: 'ol_setup_loop',
        x: 32,
        y: 28,
        inputs: {
          SETUP: {
            block: {
              type: 'ol_pin_mode',
              fields: { PIN: '13', MODE: 'OUTPUT' },
              next: {
                block: {
                  type: 'ol_pin_mode',
                  fields: { PIN: '11', MODE: 'OUTPUT' },
                },
              },
            },
          },
          LOOP: {
            block: {
              type: 'ol_digital_write',
              fields: { PIN: '13', STATE: 'HIGH' },
              next: {
                block: {
                  type: 'ol_analog_write',
                  fields: { PIN: '11', VAL: 192 },
                  next: {
                    block: {
                      type: 'ol_serial_print',
                      fields: { TEXT: 'D13 -> HIGH (5.00V)' },
                      next: {
                        block: {
                          type: 'ol_delay',
                          fields: { MS: 500 },
                          next: {
                            block: {
                              type: 'ol_digital_write',
                              fields: { PIN: '13', STATE: 'LOW' },
                              next: {
                                block: {
                                  type: 'ol_serial_print',
                                  fields: { TEXT: 'D13 -> LOW (0.00V)' },
                                  next: {
                                    block: {
                                      type: 'ol_delay',
                                      fields: { MS: 500 },
                                    },
                                  },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    ],
  },
}

function generateChain(block: Blockly.Block | null, lang: 'cpp' | 'python', indent: string): string {
  const lines: string[] = []
  let cur: Blockly.Block | null = block
  while (cur) {
    switch (cur.type) {
      case 'ol_pin_mode': {
        const pin = cur.getFieldValue('PIN')
        const mode = cur.getFieldValue('MODE')
        lines.push(
          lang === 'cpp'
            ? `${indent}pinMode(${pin}, ${mode});`
            : `${indent}pin_${pin} = Pin(${pin}, Pin.${mode === 'OUTPUT' ? 'OUT' : 'IN'})`,
        )
        break
      }
      case 'ol_digital_write': {
        const pin = cur.getFieldValue('PIN')
        const state = cur.getFieldValue('STATE')
        lines.push(
          lang === 'cpp'
            ? `${indent}digitalWrite(${pin}, ${state});`
            : `${indent}pin_${pin}.value(${state === 'HIGH' ? 1 : 0})`,
        )
        break
      }
      case 'ol_analog_write': {
        const pin = cur.getFieldValue('PIN')
        const val = cur.getFieldValue('VAL')
        lines.push(
          lang === 'cpp'
            ? `${indent}analogWrite(${pin}, ${val});`
            : `${indent}pwm_${pin}.duty(${Math.round((Number(val) / 255) * 1023)})`,
        )
        break
      }
      case 'ol_delay': {
        const ms = cur.getFieldValue('MS')
        lines.push(lang === 'cpp' ? `${indent}delay(${ms});` : `${indent}time.sleep_ms(${ms})`)
        break
      }
      case 'ol_serial_print': {
        const text = String(cur.getFieldValue('TEXT')).replace(/"/g, '\\"')
        lines.push(lang === 'cpp' ? `${indent}Serial.println("${text}");` : `${indent}print("${text}")`)
        break
      }
      case 'ol_mqtt_pub': {
        const topic = String(cur.getFieldValue('TOPIC'))
        const payload = String(cur.getFieldValue('PAYLOAD')).replace(/"/g, '\\"')
        lines.push(
          lang === 'cpp'
            ? `${indent}mqtt.publish("${topic}", "${payload}");`
            : `${indent}mqtt.publish("${topic}", "${payload}")`,
        )
        break
      }
      default:
        break
    }
    cur = cur.getNextBlock()
  }
  return lines.join('\n')
}

export function workspaceToCode(ws: Blockly.WorkspaceSvg, lang: 'cpp' | 'python'): string {
  const topBlocks = ws.getTopBlocks(true)
  const root = topBlocks.find((b) => b.type === 'ol_setup_loop')
  if (!root) {
    return lang === 'cpp'
      ? '// Drag a "setup / loop" block from Lifecycle to generate firmware'
      : '# Drag a "setup / loop" block from Lifecycle to generate MicroPython'
  }
  const setup = generateChain(root.getInputTargetBlock('SETUP'), lang, '  ')
  const loop = generateChain(root.getInputTargetBlock('LOOP'), lang, '  ')

  if (lang === 'cpp') {
    return `// Auto-generated from JaX Studio Code Blocks\n#include <Arduino.h>\n\nvoid setup() {\n  Serial.begin(9600);\n${setup}\n}\n\nvoid loop() {\n${loop}\n}\n`
  }
  return `# Auto-generated from JaX Studio Code Blocks (MicroPython)\nimport time\nfrom machine import Pin, PWM\n\n# Setup\n${setup.replace(/^ {2}/gm, '')}\n\nwhile True:\n${loop || '  pass'}\n`
}
