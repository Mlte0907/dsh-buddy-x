import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

test('tokenwindow: splits fixed 24h windows and respects pinned window', async () => {
  const { computeTokenWindow } = await import('../lib/host/tokenwindow.js')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buddyx-win-'))
  const sessionsDir = path.join(dir, 'sessions')
  fs.mkdirSync(sessionsDir, { recursive: true })
  const now = Date.now()
  const lines = [
    // Previous window (25h ago)
    JSON.stringify({ type: 'assistant/message', time: now - 25 * 3600_000, data: { message: { source: { model: 'workbuddy/deepseek-v4.1-flash' } }, usage: { inputTokens: 5000, cacheReadTokens: 0, outputTokens: 500 } } }),
    // Current window (1h ago)
    JSON.stringify({ type: 'assistant/message', time: now - 1 * 3600_000, data: { message: { source: { model: 'workbuddy/deepseek-v4.1-flash' } }, usage: { inputTokens: 10000, cacheReadTokens: 5000, outputTokens: 1000 } } }),
    // Unrelated model should be ignored
    JSON.stringify({ type: 'assistant/message', time: now - 30 * 60_000, data: { message: { source: { model: 'glm-5.3' } }, usage: { inputTokens: 99999, cacheReadTokens: 0, outputTokens: 0 } } }),
  ]
  fs.writeFileSync(path.join(sessionsDir, 'session-1.jsonl'), lines.join('\n'))

  const res = computeTokenWindow(now, { sessionsRoot: sessionsDir, pinPath: path.join(dir, 'missing-pin.json') })
  assert.equal(res.amount, 16000)
  assert.equal(res.samples, 2)
  assert.equal(res.pinned, undefined)

  // Pinned window overrides local estimation
  const pinPath = path.join(dir, 'window.json')
  fs.writeFileSync(pinPath, JSON.stringify({ resetAt: now + 3600_000 }))
  const pinned = computeTokenWindow(now, { sessionsRoot: sessionsDir, pinPath })
  assert.equal(pinned.pinned, true)
  assert.equal(pinned.remainingPercent, 0)
  assert.equal(pinned.usedPercent, 100)

  fs.rmSync(dir, { recursive: true, force: true })
})

test('compat: capabilityReport & envDiagnostics use capability-first checks', async () => {
  const { capabilityReport, envDiagnostics } = await import('../lib/host/compat.js')
  const okCtx = {
    llm: {
      registerAdapter() {},
      registerConfigurableProviders() {},
      registerModelDiscovery() {},
    },
    webServer: { register() {} },
    get: () => ({}),
  }
  const repOk = capabilityReport(okCtx)
  assert.equal(repOk.ok, true)
  assert.deepEqual(repOk.missing, [])
  const diagOk = envDiagnostics(okCtx)
  assert.equal(diagOk.compatible, true)
  assert.equal(diagOk.needsUpdate, false)

  const badCtx = { llm: {}, webServer: {} }
  const diagBad = envDiagnostics(badCtx)
  assert.equal(diagBad.compatible, false)
  assert.equal(diagBad.needsUpdate, true)
  assert.equal(diagBad.reason, 'missing-api')
  assert.ok(diagBad.capabilities.missing.includes('llm.registerAdapter'))
  assert.ok(diagBad.capabilities.missing.includes('webServer.register'))
})

test('host apply: registers routes and cleans up timers/routes via ctx.effect', async () => {
  const cfgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'buddyx-host-'))
  process.env.DSH_BUDDY_X_CONFIG_DIR = cfgDir
  const host = await import('../lib/host/index.js')

  let routeDisposed = 0
  const effects = []
  const routes = new Map()
  const registeredAdapters = []
  const mockCtx = {
    llm: {
      registerAdapter(providers) { registeredAdapters.push(...providers) },
      registerConfigurableProviders() {},
      registerModelDiscovery() {},
    },
    webServer: {
      exact: routes,
      register(opts) {
        routes.set(opts.path, opts.handler)
        return () => {
          routeDisposed++
          routes.delete(opts.path)
        }
      },
    },
    get: () => null,
    effect(fn) {
      effects.push(fn())
    },
    logger: { info() {}, warn() {} },
  }

  host.apply(mockCtx, {})
  assert.deepEqual(registeredAdapters, ['workbuddy', 'workbuddy-ai'])
  assert.ok(routes.has('/api/dsh-buddy-x/snapshot'))
  assert.ok(routes.has('/api/dsh-buddy-x/panel'))
  assert.ok(routes.has('/api/dsh-buddy-x/accounts'))
  assert.ok(routes.has('/api/dsh-buddy-x/login/start'))
  assert.ok(routes.has('/api/dsh-buddy-x/login/poll'))
  assert.ok(routes.has('/api/dsh-buddy-x/diag'))
  assert.equal(effects.length, 1)

  for (const cleanup of effects) cleanup()
  assert.equal(routeDisposed, 6)
  assert.equal(routes.size, 0)

  fs.rmSync(cfgDir, { recursive: true, force: true })
})

test('catalog: merges latest WorkBuddy snapshot models and filters internal/experimental ones', async () => {
  const { loadWorkBuddySnapshotModels, buildModelList, resolveModelMetadata } = await import('../lib/host/catalog.js')
  const snapDir = fs.mkdtempSync(path.join(os.tmpdir(), 'buddyx-snap-'))
  const sample = {
    models: [
      { id: 'future-pro', name: 'Future Pro', supportsToolCall: true, supportsImages: true, supportsReasoning: true, contextWindow: { supportedLengths: [300000, 1000000] }, maxOutputTokens: 65536 },
      { id: 'hy4dev1128a-exp1', name: 'Hy4 Exp', supportsToolCall: true, contextWindow: { supportedLengths: [960000] }, maxOutputTokens: 64000 },
      { id: 'hunyuan-image-alpha', name: 'Img', supportsToolCall: true, tags: ['text-to-image'], contextWindow: { supportedLengths: [100000] } },
      { id: 'wb-lite', name: 'Disabled', disabled: true, supportsToolCall: true, contextWindow: { supportedLengths: [100000] } },
      { id: 'codewise-completions', name: 'Internal', supportsToolCall: false, supportsExtra: true },
    ],
  }
  fs.writeFileSync(path.join(snapDir, 'acc-product-config-v3-999-test.json'), JSON.stringify(sample))

  const loaded = loadWorkBuddySnapshotModels(snapDir)
  assert.deepEqual(loaded.map((m) => m.id), ['future-pro'])

  const merged = buildModelList({ snapshotDir: snapDir })
  assert.ok(merged.some((m) => m.id === 'hy4flash-free'))
  assert.ok(merged.some((m) => m.id === 'minimax-m4'))
  assert.ok(merged.some((m) => m.id === 'glm-5.4'))
  assert.ok(merged.some((m) => m.id === 'future-pro'))
  assert.ok(!merged.some((m) => m.id === 'hy4dev1128a-exp1'))
  assert.ok(!merged.some((m) => m.id === 'hunyuan-image-alpha'))

  // Free label must strictly follow actual x0.00 multiplier (never hardcoded).
  const { formatModelDisplayName } = await import('../lib/host/catalog.js')
  assert.equal(formatModelDisplayName('kimi-k3.2-flash', 'Kimi-K3.2-Flash', 'x0.10', 'global'), 'Kimi-K3.2-Flash · x0.10')
  assert.equal(formatModelDisplayName('hy4.1-flash', 'Hy4.1 flash', 'x0.00', 'global'), 'Hy4.1 flash (免费) · x0.00')

  const meta = resolveModelMetadata('workbuddy', 'future-pro', undefined, { contextWindow: 128000, maxTokens: 8192 })
  assert.equal(meta.context.contextWindow, 1000000)
  assert.equal(meta.defaultMaxTokens, 65536)
  assert.ok(meta.reasoning && meta.reasoning.efforts.length === 4)

  // Verify duplicate Hy4 flash disambiguation and credit multipliers.
  const freeHy4 = merged.find((m) => m.id === 'hy4flash-free')
  const paidHy4 = merged.find((m) => m.id === 'hy4flash')
  const ds = merged.find((m) => m.id === 'deepseek-v4.1-flash')
  assert.equal(freeHy4?.name, 'Hy4 flash (免费) · x0.00')
  assert.equal(paidHy4?.name, 'Hy4 flash · x0.03')
  assert.equal(ds?.name, 'DeepSeek-V4.1-Flash · x0.11')

  // Verify snapshot credit multiplier overrides builtin multiplier.
  fs.writeFileSync(
    path.join(snapDir, 'acc-product-config-v3-1000-override.json'),
    JSON.stringify({
      models: [
        { id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash', credits: 'x0.05', supportsToolCall: true, contextWindow: { supportedLengths: [1000000] }, maxOutputTokens: 128000 },
      ],
    }),
  )
  const overridden = buildModelList({ snapshotDir: snapDir })
  assert.equal(overridden.find((m) => m.id === 'deepseek-v4.1-flash')?.name, 'DeepSeek-V4.1-Flash · x0.05')

  // Default Config.knownModels is [] -> still merges the latest local snapshot file.
  const withEmptyDefault = buildModelList({ knownModels: [], snapshotDir: snapDir })
  assert.equal(withEmptyDefault.find((m) => m.id === 'deepseek-v4.1-flash')?.name, 'DeepSeek-V4.1-Flash · x0.05')

  // Explicit non-empty knownModels overrides the merged catalog.
  const withExplicit = buildModelList({ knownModels: ['custom-only'], snapshotDir: snapDir })
  assert.deepEqual(withExplicit.map((m) => m.id), ['custom-only'])

  fs.rmSync(snapDir, { recursive: true, force: true })
})

test('catalog: fetchGlobalModels probes /v3/config, caches, merges, and sets preferred realm', async () => {
  const { fetchGlobalModels, mergeCatalogWithGlobal, resolveModelPreferredRealm, clearGlobalModelsCache, buildModelList } = await import('../lib/host/catalog.js')
  clearGlobalModelsCache()
  const origFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async (url, opts) => {
    calls++
    assert.equal(String(url), 'https://www.workbuddy.ai/v3/config')
    assert.equal(opts.headers['x-domain'], 'www.workbuddy.ai')
    const ua = opts.headers['user-agent']
    if (ua.includes('WorkBuddy AI')) {
      return new Response(JSON.stringify({ data: { models: [{ id: 'gpt-6-sol', name: 'GPT-6 Sol', credits: 'x1.20', supportsToolCall: true, contextWindow: { supportedLengths: [400000] }, maxOutputTokens: 64000 }, { id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash', credits: 'x0.00', supportsToolCall: true, contextWindow: { supportedLengths: [1000000] }, maxOutputTokens: 393216 }] } }), { status: 200 })
    }
    return new Response(JSON.stringify({ data: { models: [{ id: 'gpt-6-astra', name: 'GPT-6 Astra', credits: 'x0.80', supportsToolCall: true, contextWindow: { supportedLengths: [400000] }, maxOutputTokens: 64000 }] } }), { status: 200 })
  }
  try {
    const gAcc = { id: 'g1', name: 'G', uid: 'u-g1', access: 'tok', refresh: '', expires: Date.now() + 3600_000, refreshExpiresAt: 0, domain: 'www.workbuddy.ai', realm: 'global', tokenType: 'Bearer' }
    const fetched = await fetchGlobalModels(gAcc)
    assert.equal(calls, 2)
    assert.ok(fetched.some((m) => m.id === 'gpt-6-sol'))
    assert.ok(fetched.some((m) => m.id === 'gpt-6-astra'))

    // Cache hit avoids extra requests
    await fetchGlobalModels(gAcc)
    assert.equal(calls, 2)

    const merged = mergeCatalogWithGlobal(buildModelList({ syncLocalSnapshot: false }), fetched)
    const sol = merged.find((m) => m.id === 'gpt-6-sol')
    assert.equal(sol?.name, 'GPT-6 Sol · x1.20')
    assert.equal(resolveModelPreferredRealm('gpt-6-sol'), 'global')
    assert.equal(resolveModelPreferredRealm('hy4flash-free'), undefined)
    assert.equal(resolveModelPreferredRealm('space-bunny'), 'cn')
    assert.equal(resolveModelPreferredRealm('deepseek-v4.1-flash'), undefined)

    // Verify dedicated Global model list disambiguates free/paid/SG variants & includes all probed families
    const { buildGlobalModelList } = await import('../lib/host/catalog.js')
    const gList = buildGlobalModelList()
    assert.ok(gList.some((m) => m.id === 'gpt-6.3-astra'))
    assert.ok(gList.some((m) => m.id === 'gpt-6.1-terra'))
    assert.ok(gList.some((m) => m.id === 'gemini-4-argon'))
    assert.ok(gList.some((m) => m.id === 'grok-4.7'))
    assert.equal(gList.find((m) => m.id === 'kimi-k3.2-flash')?.name, 'Kimi-K3.2-Flash · x0.10')
    assert.equal(gList.find((m) => m.id === 'kimi-k3.2-flash-paid')?.name, 'Kimi-K3.2-Flash · x0.10')
    assert.equal(gList.find((m) => m.id === 'deepseek-v4.1-flash')?.name, 'DeepSeek-V4.1-Flash (免费) · x0.00')
    assert.equal(gList.find((m) => m.id === 'deepseek-v4.1-flash-sg')?.name, 'DeepSeek-V4.1-Flash (SG) · x0.11')
    assert.equal(gList.find((m) => m.id === 'max-model')?.name, 'Max · x1.33')
  } finally {
    globalThis.fetch = origFetch
    clearGlobalModelsCache()
  }
})
