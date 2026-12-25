import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

function setupTempConfig() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buddyx-pacing-'))
  process.env.DSH_BUDDY_X_CONFIG_DIR = dir
  process.env.WORKBUDDY_LEGACY_CONFIG_DIR = path.join(dir, 'no-legacy')
  return dir
}

async function consumeStream(gen) {
  const out = []
  for await (const p of gen) out.push(p)
  return out
}

test('engine: streamChatRaw refreshes once on 401 HTML and fails over with readable error on revoked 12153', async () => {
  const cfgDir = setupTempConfig()
  const auth = await import('../lib/host/auth.js')
  const engine = await import('../lib/host/engine.js')
  const pacing = await import('../lib/host/pacing.js')
  auth.clearAccountHealth()
  pacing.resetPacingState()
  pacing.configurePacing({
    maxConcurrencyPerAccount: 1,
    minAccountIntervalMs: 0,
    maxAccountRpm: 100,
    maxConcurrencyPerRealm: 2,
    minRealmIntervalMs: 0,
    realmJitterMs: 0,
    maxRealmRpm: 100,
  })

  const origFetch = globalThis.fetch
  const future = Date.now() + 3600_000
  const apisix401Html = '<html>\r\n<head><title>401 Authorization Required</title></head>\r\n<body><center>openresty</center></body></html>'
  const wwwAuth = 'Bearer realm="copilot", error="invalid_token", error_description="Session has been revoked, please login again"'

  try {
    // Case 1: refresh succeeds -> transparently retries and streams 200
    const a1 = auth.addAccount({ id: 'p401-ok', name: 'OkRefresh', uid: 'u1', access: 'old-ok', refresh: 'ref-ok', expires: future })
    let refreshCount = 0
    globalThis.fetch = async (url, opts) => {
      if (String(url).includes('/token/refresh')) {
        refreshCount++
        return new Response(JSON.stringify({ code: 0, data: { accessToken: 'new-ok', refreshToken: 'ref-ok-2', expiresIn: 7200 } }), { status: 200 })
      }
      if (opts.headers.authorization === 'Bearer old-ok') {
        return new Response(apisix401Html, { status: 401, headers: { 'www-authenticate': wwwAuth } })
      }
      return new Response('data: {"choices":[{"delta":{"content":"recovered"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n', { status: 200 })
    }
    const okOut = await consumeStream(engine.streamChatRaw({ model: 'hy4flash-free', messages: [{ role: 'user', content: 'hi' }], auth: a1 }))
    assert.equal(refreshCount, 1)
    assert.ok(okOut.includes('[DONE]'))
    assert.equal(auth.getAccountHealth('p401-ok')?.authExpired, false)

    // Case 2: both accounts revoked -> marks authExpired, fails over, throws readable message without HTML
    auth.removeAccount('p401-ok')
    auth.addAccount({ id: 'rev1', name: 'Rev1', uid: 'ur1', access: 'dead1', refresh: 'rdead1', expires: future })
    auth.addAccount({ id: 'rev2', name: 'Rev2', uid: 'ur2', access: 'dead2', refresh: 'rdead2', expires: future })
    const seenAuth = []
    globalThis.fetch = async (url, opts) => {
      if (String(url).includes('/token/refresh')) {
        return new Response(JSON.stringify({ code: 12153, msg: 'invalid_grant: refresh token revoked' }), { status: 401 })
      }
      seenAuth.push(opts.headers.authorization)
      return new Response(apisix401Html, { status: 401, headers: { 'www-authenticate': wwwAuth } })
    }
    await assert.rejects(
      () => consumeStream(engine.streamChatRaw({ model: 'hy4flash-free', realm: 'cn', messages: [{ role: 'user', content: 'hi' }] })),
      (err) => {
        assert.ok(err instanceof Error)
        assert.equal(err.status, 401)
        assert.ok(!/<html>|openresty/i.test(err.message), `unexpected HTML in error: ${err.message}`)
        assert.match(err.message, /登录已失效/)
        assert.match(err.message, /revoked/i)
        assert.equal((err.message.match(/WorkBuddy HTTP 401（登录已失效/g) || []).length, 1, `duplicate 401 prefix: ${err.message}`)
        return true
      },
    )
    assert.deepEqual(seenAuth.sort(), ['Bearer dead1', 'Bearer dead2'])
    assert.equal(auth.getAccountHealth('rev1')?.authExpired, true)
    assert.equal(auth.getAccountHealth('rev2')?.authExpired, true)
  } finally {
    globalThis.fetch = origFetch
    auth.clearAccountHealth()
    pacing.resetPacingState()
    fs.rmSync(cfgDir, { recursive: true, force: true })
  }
})

test('pacing: spread strategy distributes concurrent requests across distinct accounts with per-account concurrency <= 1', async () => {
  const cfgDir = setupTempConfig()
  const auth = await import('../lib/host/auth.js')
  const engine = await import('../lib/host/engine.js')
  const pacing = await import('../lib/host/pacing.js')
  auth.clearAccountHealth()
  pacing.resetPacingState()
  pacing.configurePacing({
    strategy: 'spread',
    maxConcurrencyPerAccount: 1,
    minAccountIntervalMs: 80,
    maxAccountRpm: 100,
    maxConcurrencyPerRealm: 2,
    minRealmIntervalMs: 0,
    realmJitterMs: 0,
    maxRealmRpm: 100,
  })

  const origFetch = globalThis.fetch
  const future = Date.now() + 3600_000
  auth.addAccount({ id: 'c1', name: 'C1', uid: 'uc1', access: 'tok-c1', expires: future })
  auth.addAccount({ id: 'c2', name: 'C2', uid: 'uc2', access: 'tok-c2', expires: future })

  const activeByToken = new Map()
  let maxPerAccount = 0
  const startedOrder = []

  globalThis.fetch = async (_url, opts) => {
    const tok = opts.headers.authorization
    const cur = (activeByToken.get(tok) || 0) + 1
    activeByToken.set(tok, cur)
    if (cur > maxPerAccount) maxPerAccount = cur
    startedOrder.push(tok)
    await new Promise((r) => setTimeout(r, 60))
    activeByToken.set(tok, activeByToken.get(tok) - 1)
    return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n', { status: 200 })
  }

  try {
    const [r1, r2] = await Promise.all([
      consumeStream(engine.streamChatRaw({ model: 'hy4flash-free', realm: 'cn', messages: [{ role: 'user', content: '1' }] })),
      consumeStream(engine.streamChatRaw({ model: 'hy4flash-free', realm: 'cn', messages: [{ role: 'user', content: '2' }] })),
    ])
    assert.ok(r1.includes('[DONE]') && r2.includes('[DONE]'))
    assert.equal(maxPerAccount, 1)
    assert.deepEqual(startedOrder.sort(), ['Bearer tok-c1', 'Bearer tok-c2'])
  } finally {
    globalThis.fetch = origFetch
    auth.clearAccountHealth()
    pacing.resetPacingState()
    fs.rmSync(cfgDir, { recursive: true, force: true })
  }
})

test('pacing: most-credits in spread strategy switches to another account while top account cools down', async () => {
  const cfgDir = setupTempConfig()
  const auth = await import('../lib/host/auth.js')
  const engine = await import('../lib/host/engine.js')
  const pacing = await import('../lib/host/pacing.js')
  auth.clearAccountHealth()
  pacing.resetPacingState()
  pacing.configurePacing({
    strategy: 'spread',
    maxConcurrencyPerAccount: 1,
    minAccountIntervalMs: 300,
    maxAccountRpm: 100,
    maxConcurrencyPerRealm: 2,
    minRealmIntervalMs: 0,
    realmJitterMs: 0,
    maxRealmRpm: 100,
  })

  const origFetch = globalThis.fetch
  const future = Date.now() + 3600_000
  auth.addAccount({ id: 'mc1', name: 'High', uid: 'umc1', access: 'tok-high', expires: future })
  auth.addAccount({ id: 'mc2', name: 'Low', uid: 'umc2', access: 'tok-low', expires: future })
  auth.recordAccountHealth('mc1', { remainingCredits: 9000, ok: true })
  auth.recordAccountHealth('mc2', { remainingCredits: 1000, ok: true })
  auth.setMode('most-credits')

  const seen = []
  globalThis.fetch = async (_url, opts) => {
    seen.push(opts.headers.authorization)
    return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n', { status: 200 })
  }

  try {
    await consumeStream(engine.streamChatRaw({ model: 'hy4flash-free', realm: 'cn', messages: [{ role: 'user', content: 'first' }] }))
    await consumeStream(engine.streamChatRaw({ model: 'hy4flash-free', realm: 'cn', messages: [{ role: 'user', content: 'second' }] }))
    assert.deepEqual(seen, ['Bearer tok-high', 'Bearer tok-low'])
  } finally {
    globalThis.fetch = origFetch
    auth.clearAccountHealth()
    pacing.resetPacingState()
    fs.rmSync(cfgDir, { recursive: true, force: true })
  }
})

test('pacing: enforces realm concurrency & spacing and releases cleanly on AbortSignal', async () => {
  const pacing = await import('../lib/host/pacing.js')
  pacing.resetPacingState()
  pacing.configurePacing({
    strategy: 'spread',
    maxConcurrencyPerAccount: 1,
    minAccountIntervalMs: 0,
    maxAccountRpm: 100,
    maxConcurrencyPerRealm: 1,
    minRealmIntervalMs: 80,
    realmJitterMs: 0,
    maxRealmRpm: 100,
  })

  try {
    const accounts = [{ id: 's1' }, { id: 's2' }]
    // 1. Occupy the single realm slot
    const t0 = Date.now()
    const slot1 = await pacing.acquireCandidateSlot(accounts, 'cn')
    assert.equal(slot1.account.id, 's1')
    assert.equal(pacing.getPacingSnapshot().realms.cn.inFlight, 1)

    // 2. Waiting request aborted -> rejects promptly and does not leak slot
    const ac = new AbortController()
    const abortedPromise = pacing.acquireCandidateSlot(accounts, 'cn', { signal: ac.signal })
    setTimeout(() => ac.abort(new Error('user cancelled')), 20)
    await assert.rejects(() => abortedPromise, /user cancelled/)
    assert.equal(pacing.getPacingSnapshot().realms.cn.inFlight, 1)

    // 3. Release slot1 -> next acquire respects minRealmIntervalMs from slot1 start and prefers different account s2
    slot1.release()
    slot1.release() // idempotent
    assert.equal(pacing.getPacingSnapshot().realms.cn.inFlight, 0)

    const slot2 = await pacing.acquireCandidateSlot(accounts, 'cn')
    const elapsed = Date.now() - t0
    assert.equal(slot2.account.id, 's2')
    assert.ok(elapsed >= 75, `expected realm spacing >= 75ms from start, got ${elapsed}ms`)
    slot2.release()
    assert.equal(pacing.getPacingSnapshot().realms.cn.inFlight, 0)
  } finally {
    pacing.resetPacingState()
  }
})

test('pacing: default sticky strategy reuses same account until failover, then stays on backup', async () => {
  const cfgDir = setupTempConfig()
  const auth = await import('../lib/host/auth.js')
  const engine = await import('../lib/host/engine.js')
  const pacing = await import('../lib/host/pacing.js')
  auth.clearAccountHealth()
  pacing.resetPacingState()
  pacing.configurePacing({
    minAccountIntervalMs: 30,
    minRealmIntervalMs: 0,
    realmJitterMs: 0,
    maxAccountRpm: 100,
    maxRealmRpm: 100,
  })
  assert.equal(pacing.getPacingSnapshot().config.strategy, 'sticky')

  const origFetch = globalThis.fetch
  const future = Date.now() + 3600_000
  auth.addAccount({ id: 'st1', name: 'Primary', uid: 'ust1', access: 'tok-st1', expires: future })
  auth.addAccount({ id: 'st2', name: 'Backup', uid: 'ust2', access: 'tok-st2', expires: future })

  const seen = []
  let failPrimary = false
  globalThis.fetch = async (_url, opts) => {
    const tok = opts.headers.authorization
    seen.push(tok)
    if (failPrimary && tok === 'Bearer tok-st1') {
      return new Response('quota exhausted', { status: 402 })
    }
    return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n', { status: 200 })
  }

  try {
    // 1. Sequential and concurrent requests stick to primary account
    await Promise.all([
      consumeStream(engine.streamChatRaw({ model: 'hy4flash-free', realm: 'cn', messages: [{ role: 'user', content: 'a' }] })),
      consumeStream(engine.streamChatRaw({ model: 'hy4flash-free', realm: 'cn', messages: [{ role: 'user', content: 'b' }] })),
    ])
    assert.deepEqual(seen, ['Bearer tok-st1', 'Bearer tok-st1'])

    // 2. Primary hits 402 -> cools down 60m, fails over to backup, and subsequent request sticks to backup
    failPrimary = true
    await consumeStream(engine.streamChatRaw({ model: 'hy4flash-free', realm: 'cn', messages: [{ role: 'user', content: 'c' }] }))
    assert.ok((auth.getAccountHealth('st1')?.cooldownUntil || 0) > Date.now() + 30 * 60_000)
    await consumeStream(engine.streamChatRaw({ model: 'hy4flash-free', realm: 'cn', messages: [{ role: 'user', content: 'd' }] }))
    assert.deepEqual(seen, ['Bearer tok-st1', 'Bearer tok-st1', 'Bearer tok-st1', 'Bearer tok-st2', 'Bearer tok-st2'])
    assert.equal(pacing.getStickyAccountId('cn'), 'st2')
  } finally {
    globalThis.fetch = origFetch
    auth.clearAccountHealth()
    pacing.resetPacingState()
    fs.rmSync(cfgDir, { recursive: true, force: true })
  }
})

test('engine: keeps x-conversation-id stable within same conversation and varies across conversations', async () => {
  const cfgDir = setupTempConfig()
  const auth = await import('../lib/host/auth.js')
  const engine = await import('../lib/host/engine.js')
  const pacing = await import('../lib/host/pacing.js')
  auth.clearAccountHealth()
  pacing.resetPacingState()
  pacing.configurePacing({
    minAccountIntervalMs: 0,
    minRealmIntervalMs: 0,
    realmJitterMs: 0,
    maxAccountRpm: 100,
    maxRealmRpm: 100,
  })

  const origFetch = globalThis.fetch
  const convIds = []
  globalThis.fetch = async (_url, opts) => {
    convIds.push(opts.headers['x-conversation-id'])
    return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n', { status: 200 })
  }

  const acc = auth.addAccount({ id: 'cv1', name: 'Conv', uid: 'ucv1', access: 'tok-cv1', expires: Date.now() + 3600_000 })
  try {
    await consumeStream(engine.streamChatRaw({
      model: 'hy4flash-free',
      auth: acc,
      messages: [{ role: 'user', content: '第一轮问题' }],
    }))
    await consumeStream(engine.streamChatRaw({
      model: 'hy4flash-free',
      auth: acc,
      messages: [
        { role: 'user', content: '第一轮问题' },
        { role: 'assistant', content: '回答' },
        { role: 'user', content: '继续追问' },
      ],
    }))
    await consumeStream(engine.streamChatRaw({
      model: 'hy4flash-free',
      auth: acc,
      messages: [{ role: 'user', content: '全新的另一个对话' }],
    }))
    assert.equal(convIds.length, 3)
    assert.match(convIds[0], /^[0-9a-f]{32}$/)
    assert.equal(convIds[0], convIds[1])
    assert.notEqual(convIds[0], convIds[2])
  } finally {
    globalThis.fetch = origFetch
    auth.clearAccountHealth()
    pacing.resetPacingState()
    fs.rmSync(cfgDir, { recursive: true, force: true })
  }
})
