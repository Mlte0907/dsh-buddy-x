#!/usr/bin/env node
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const clientPath = join(root, 'lib', 'client.js')
const source = readFileSync(clientPath, 'utf8')

// 1. Purity check: must NOT hijack host model selector styles.
for (const forbidden of ['triggerLabel', 'triggerEffort', 'triggerIcon', 'chevron']) {
  assert.ok(!source.includes(forbidden), `client.js must not contain forbidden host selector "${forbidden}"`)
}
assert.ok(!source.includes('button[aria-haspopup="menu"] [class*='), 'client.js must not inject global menu selector overrides')

// 2. Load check inside minimal window.__ModuleLoader__ sandbox.
let loadedId = null
let exported = null
const reactStub = {
  createElement: (...args) => ({ args }),
  Fragment: Symbol('Fragment'),
  useState: (v) => [typeof v === 'function' ? v() : v, () => {}],
  useEffect: () => {},
  useRef: (v) => ({ current: v }),
  useCallback: (fn) => fn,
}
const sandbox = {
  console,
  window: {
    __ModuleLoader__: {
      load({ id, factory }) {
        loadedId = id
        exported = factory((spec) => {
          if (spec === 'react') return reactStub
          if (spec === 'react-dom') return { createPortal: (el) => el }
          throw new Error(`unexpected external require: ${spec}`)
        })
      },
    },
  },
}
vm.runInNewContext(source, sandbox, { filename: clientPath })

assert.equal(loadedId, 'dsh-buddy-x')
assert.ok(exported && Array.isArray(exported.inject) && exported.inject.includes('slots'))
assert.equal(typeof exported.apply, 'function')

const injectedSlots = []
const registeredSlots = []
exported.apply({
  slots: {
    inject(slotName, fn) {
      injectedSlots.push(slotName)
      fn()
    },
    register(meta, component) {
      registeredSlots.push({ name: meta.name, id: meta.id, hasComponent: typeof component === 'function' })
    },
  },
})

assert.deepEqual(injectedSlots, ['settings.section', 'conversation.input.right', 'settings.section.icon'])
assert.equal(registeredSlots.length, 3)
for (const r of registeredSlots) {
  assert.equal(r.hasComponent, true, `slot ${r.name} component must be a function`)
}

console.log('[dsh-buddy-x] client smoke test passed (3 slots registered, 0 host CSS hijacks)')
