import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function setupIsolatedEnv() {
  const target = makeTempDir('buddyx-cfg-')
  const legacy = makeTempDir('buddyx-legacy-')
  process.env.DSH_BUDDY_X_CONFIG_DIR = target
  process.env.WORKBUDDY_LEGACY_CONFIG_DIR = legacy
  return { target, legacy }
}

test('storage: migrates legacy config read-only with 0600 permissions', async () => {
  const { target, legacy } = setupIsolatedEnv()
  const legacyAccounts = {
    mode: 'roundrobin',
    active: 'u1',
    rr: 0,
    accounts: [{ id: 'u1', name: 'Main', access: 'tok1', refresh: 'ref1', expires: Date.now() + 3600_000, uid: 'u1', domain: 'www.workbuddy.cn', tokenType: 'Bearer' }],
  }
  const legacyPath = path.join(legacy, 'accounts.json')
  fs.writeFileSync(legacyPath, JSON.stringify(legacyAccounts, null, 2))
  fs.writeFileSync(path.join(legacy, 'mode.json'), JSON.stringify({ viaMagpie: false, autoCheckin: true }))

  const storage = await import('../lib/host/storage.js')
  const migrated = storage.ensureMigratedFromLegacy()
  assert.equal(migrated, true)

  const dstAccounts = path.join(target, 'accounts.json')
  assert.ok(fs.existsSync(dstAccounts))
  assert.ok(fs.existsSync(path.join(target, 'mode.json')))
  assert.equal(fs.readFileSync(legacyPath, 'utf8').includes('tok1'), true, 'legacy file must remain untouched')
  const mode = fs.statSync(dstAccounts).mode & 0o777
  assert.equal(mode, 0o600)

  // Calling again does not re-migrate.
  assert.equal(storage.ensureMigratedFromLegacy(), false)

  fs.rmSync(target, { recursive: true, force: true })
  fs.rmSync(legacy, { recursive: true, force: true })
})

test('auth: peekAccounts does not advance rr; acquireAuthCandidates rotates; removeAccount updates active', async () => {
  const { target, legacy } = setupIsolatedEnv()
  const auth = await import('../lib/host/auth.js')

  const future = Date.now() + 3600_000
  auth.addAccount({ id: 'a1', name: 'One', uid: 'u1', access: 't1', expires: future })
  auth.addAccount({ id: 'a2', name: 'Two', uid: 'u2', access: 't2', expires: future })
  auth.addAccount({ id: 'a3', name: 'Three', uid: 'u3', access: 't3', expires: future })

  // peekAccounts must never advance rr
  const p1 = await auth.peekAccounts()
  const p2 = await auth.peekAccounts()
  assert.deepEqual(p1.map((a) => a.id), ['a1', 'a2', 'a3'])
  assert.deepEqual(p2.map((a) => a.id), ['a1', 'a2', 'a3'])
  assert.equal(auth.readState().rr, 0)

  // acquireAuthCandidates rotates rr in roundrobin mode
  const c1 = await auth.acquireAuthCandidates()
  const c2 = await auth.acquireAuthCandidates()
  assert.equal(c1[0].id, 'a1')
  assert.equal(c2[0].id, 'a2')

  // single mode pins active account first without advancing rr
  auth.setMode('single', 'a3')
  const rrBefore = auth.readState().rr
  const s1 = await auth.acquireAuthCandidates()
  assert.equal(s1[0].id, 'a3')
  assert.equal(auth.readState().rr, rrBefore)

  // removeAccount removes active and falls back to first remaining
  const rem = auth.removeAccount('a3')
  assert.equal(rem.removed, true)
  assert.equal(rem.active, 'a1')
  assert.deepEqual(rem.accounts.map((a) => a.id), ['a1', 'a2'])

  assert.equal(auth.removeAccount('missing').removed, false)

  fs.rmSync(target, { recursive: true, force: true })
  fs.rmSync(legacy, { recursive: true, force: true })
})

test('auth: claimDailyCheckin handles code 0 and code 10001', async () => {
  const { target, legacy } = setupIsolatedEnv()
  const auth = await import('../lib/host/auth.js')
  const origFetch = globalThis.fetch
  let nextCode = 0

  globalThis.fetch = async () => new Response(JSON.stringify({ code: nextCode, msg: nextCode === 10001 ? 'already' : 'OK', data: { today_credit: 50 } }), { status: 200 })
  try {
    const acc = { id: 'a1', name: 'One', uid: 'u1', access: 'tok', refresh: '', expires: Date.now() + 3600_000, refreshExpiresAt: 0, domain: 'www.workbuddy.cn', tokenType: 'Bearer' }
    nextCode = 0
    const r1 = await auth.claimDailyCheckin(acc)
    assert.equal(r1.ok, true)
    assert.equal(r1.already, false)

    nextCode = 10001
    const r2 = await auth.claimDailyCheckin(acc)
    assert.equal(r2.ok, true)
    assert.equal(r2.already, true)

    nextCode = 50002
    const r3 = await auth.claimDailyCheckin(acc)
    assert.equal(r3.ok, false)
  } finally {
    globalThis.fetch = origFetch
    fs.rmSync(target, { recursive: true, force: true })
    fs.rmSync(legacy, { recursive: true, force: true })
  }
})

test('auth: fetchCredits auto-refreshes once on 401 and sets authExpired when revoked', async () => {
  const { target, legacy } = setupIsolatedEnv()
  const auth = await import('../lib/host/auth.js')
  const origFetch = globalThis.fetch
  const future = Date.now() + 3600_000
  const acc = auth.addAccount({ id: 'a401', name: 'ExpireTest', uid: 'u401', access: 'old-tok', refresh: 'ref-tok', expires: future })

  // Case 1: first billing call 401 -> refresh succeeds -> retry billing succeeds
  let step = 0
  globalThis.fetch = async (url, opts) => {
    step++
    if (String(url).includes('/token/refresh')) {
      return new Response(JSON.stringify({ code: 0, data: { accessToken: 'new-tok', refreshToken: 'new-ref', expiresIn: 7200 } }), { status: 200 })
    }
    if (opts.headers.authorization === 'Bearer old-tok') {
      return new Response(JSON.stringify({ code: 401, msg: 'expired' }), { status: 401 })
    }
    return new Response(JSON.stringify({ code: 0, data: { SubscriptionPackageName: '体验版', IsPaidUser: false, Packages: [{ CycleTotalCapacity: 1000, CycleUsedCapacity: 200, CycleRemainCapacity: 800 }], CreditGroups: [] } }), { status: 200 })
  }
  try {
    const res = await auth.fetchCredits(acc)
    assert.equal(step, 3)
    assert.equal(res.credits.remaining, 800)
    assert.equal(auth.readState().accounts[0].access, 'new-tok')

    // Case 2: first billing call 401 -> refresh revoked -> throws authExpired: true
    globalThis.fetch = async (url) => {
      if (String(url).includes('/token/refresh')) {
        return new Response(JSON.stringify({ code: 12153, msg: 'invalid_grant: refresh token revoked' }), { status: 401 })
      }
      return new Response(JSON.stringify({ msg: 'unauthorized' }), { status: 401 })
    }
    await assert.rejects(
      () => auth.fetchCredits(acc),
      (err) => err && err.authExpired === true && /revoked|登录已失效/.test(err.message),
    )
  } finally {
    globalThis.fetch = origFetch
    fs.rmSync(target, { recursive: true, force: true })
    fs.rmSync(legacy, { recursive: true, force: true })
  }
})

test('auth: most-credits orders by remaining balance and skips expired/cooldown accounts', async () => {
  const { target, legacy } = setupIsolatedEnv()
  const auth = await import('../lib/host/auth.js')
  auth.clearAccountHealth()

  const future = Date.now() + 3600_000
  auth.addAccount({ id: 'm1', name: 'Low', uid: 'u1', access: 't1', expires: future })
  auth.addAccount({ id: 'm2', name: 'High', uid: 'u2', access: 't2', expires: future })
  auth.addAccount({ id: 'm3', name: 'Dead', uid: 'u3', access: 't3', expires: future })
  auth.addAccount({ id: 'm4', name: 'Cooldown', uid: 'u4', access: 't4', expires: future })

  auth.recordAccountHealth('m1', { remainingCredits: 500, ok: true })
  auth.recordAccountHealth('m2', { remainingCredits: 4000, ok: true })
  auth.recordAccountHealth('m3', { remainingCredits: 9999, authExpired: true })
  auth.recordAccountHealth('m4', { remainingCredits: 8888, cooldownUntil: Date.now() + 60_000 })

  auth.setMode('most-credits')
  const order = await auth.acquireAuthCandidates()
  assert.deepEqual(order.map((a) => a.id), ['m2', 'm1', 'm3', 'm4'])

  // Re-adding m3 clears its expired health flag.
  auth.addAccount({ id: 'm3', name: 'DeadRecovered', uid: 'u3', access: 't3-new', expires: future })
  auth.recordAccountHealth('m3', { remainingCredits: 9999, ok: true })
  const orderAfter = await auth.acquireAuthCandidates()
  assert.equal(orderAfter[0].id, 'm3')

  auth.clearAccountHealth()
  fs.rmSync(target, { recursive: true, force: true })
  fs.rmSync(legacy, { recursive: true, force: true })
})

test('auth: renameAccount persists remark and listAccounts exposes health', async () => {
  const { target, legacy } = setupIsolatedEnv()
  const auth = await import('../lib/host/auth.js')
  auth.clearAccountHealth()

  auth.addAccount({ id: 'r1', name: 'OldName', uid: 'u1', access: 't1', expires: Date.now() + 3600_000 })
  const futureCd = Date.now() + 180_000
  auth.recordAccountHealth('r1', { cooldownUntil: futureCd, remainingCredits: 321 })

  const ren = auth.renameAccount('r1', '主力号')
  assert.equal(ren.renamed, true)
  assert.equal(ren.accounts[0].name, '主力号')
  assert.equal(ren.accounts[0].health?.cooldownUntil, futureCd)
  assert.equal(ren.accounts[0].health?.remainingCredits, 321)

  assert.equal(auth.renameAccount('r1', '   ').renamed, false)
  assert.equal(auth.renameAccount('missing', 'X').renamed, false)

  auth.clearAccountHealth()
  fs.rmSync(target, { recursive: true, force: true })
  fs.rmSync(legacy, { recursive: true, force: true })
})

test('auth: realm resolution, UA headers, refresh singleflight, and realm-scoped candidate selection', async () => {
  const { target, legacy } = setupIsolatedEnv()
  const auth = await import('../lib/host/auth.js')
  auth.clearAccountHealth()

  assert.equal(auth.resolveRealm(undefined, 'www.workbuddy.ai'), 'global')
  assert.equal(auth.resolveRealm(undefined, 'www.workbuddy.cn'), 'cn')
  assert.equal(auth.resolveRealm('global', 'www.workbuddy.cn'), 'global')
  assert.equal(auth.baseUrlForRealm('global'), 'https://www.workbuddy.ai')
  assert.equal(auth.baseUrlForRealm('cn'), 'https://copilot.tencent.com')
  assert.match(auth.chatUserAgentForRealm('global'), /WorkBuddy AI/)
  assert.ok(!auth.chatUserAgentForRealm('cn').includes('WorkBuddy AI'))

  // Refresh singleflight: 3 concurrent refreshes must only hit upstream once
  const acc = auth.addAccount({ id: 'sf1', name: 'SF', uid: 'u-sf', access: 'old', refresh: 'rt-1', domain: 'www.workbuddy.ai', expires: Date.now() + 3600_000 })
  assert.equal(acc.realm, 'global')
  const origFetch = globalThis.fetch
  let refreshCalls = 0
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes('/token/refresh')) {
      refreshCalls++
      assert.ok(String(url).startsWith('https://www.workbuddy.ai/'))
      assert.equal(opts.headers['x-domain'], 'www.workbuddy.ai')
      await new Promise((r) => setTimeout(r, 40))
      return new Response(JSON.stringify({ code: 0, data: { accessToken: 'new-sf', refreshToken: 'rt-2', expiresIn: 7200, domain: 'www.workbuddy.ai' } }), { status: 200 })
    }
    return new Response('{}', { status: 404 })
  }
  try {
    const [r1, r2, r3] = await Promise.all([
      auth.refreshAuth(acc),
      auth.refreshAuth(acc),
      auth.refreshAuth(acc),
    ])
    assert.equal(refreshCalls, 1)
    assert.equal(r1.access, 'new-sf')
    assert.equal(r2.access, 'new-sf')
    assert.equal(r3.access, 'new-sf')
  } finally {
    globalThis.fetch = origFetch
  }

  // Realm-scoped selection
  auth.addAccount({ id: 'cn1', name: 'CN1', uid: 'u-cn1', access: 'cn-tok', domain: 'www.workbuddy.cn', expires: Date.now() + 3600_000 })
  const onlyGlobal = await auth.acquireAuthCandidates(Date.now(), 'global')
  assert.deepEqual(onlyGlobal.map((a) => a.id), ['sf1'])
  const onlyCn = await auth.acquireAuthCandidates(Date.now(), 'cn')
  assert.deepEqual(onlyCn.map((a) => a.id), ['cn1'])

  // Strict realm isolation returns [] when that realm has no accounts
  auth.removeAccount('sf1')
  const strictEmpty = await auth.acquireAuthCandidates(Date.now(), 'global', true)
  assert.deepEqual(strictEmpty, [])

  auth.clearAccountHealth()
  fs.rmSync(target, { recursive: true, force: true })
  fs.rmSync(legacy, { recursive: true, force: true })
})

test('auth: claimDailyCheckin and fetchCheckinStatus reject 401 HTML and auto-refresh once when possible', async () => {
  const { target, legacy } = setupIsolatedEnv()
  const auth = await import('../lib/host/auth.js')
  auth.clearAccountHealth()
  const origFetch = globalThis.fetch
  const future = Date.now() + 3600_000
  const apisix401Html = '<html><head><title>401 Authorization Required</title></head><body>openresty APISIX</body></html>'
  const wwwAuth = 'Bearer realm="copilot", error="invalid_token", error_description="Session has been revoked, please login again"'

  try {
    // Case 1: 401 HTML with no refresh -> never fake success, sets authExpired
    const accNoRefresh = auth.addAccount({ id: 'ck1', name: 'NoRef', uid: 'uck1', access: 'dead-tok', refresh: '', expires: future })
    globalThis.fetch = async () => new Response(apisix401Html, { status: 401, headers: { 'www-authenticate': wwwAuth } })

    const claimFail = await auth.claimDailyCheckin(accNoRefresh)
    assert.equal(claimFail.ok, false)
    assert.equal(claimFail.already, false)
    assert.ok(!claimFail.msg.includes('<html>'))
    assert.match(claimFail.msg, /Session has been revoked/)
    assert.equal(auth.getAccountHealth('ck1')?.authExpired, true)

    await assert.rejects(
      () => auth.fetchCheckinStatus(accNoRefresh),
      (err) => err && err.authExpired === true && /Session has been revoked/.test(err.message),
    )

    // Case 2: 200 non-JSON HTML -> rejected instead of silent code=0
    globalThis.fetch = async () => new Response('<html>blocked</html>', { status: 200 })
    const nonJson = await auth.claimDailyCheckin(accNoRefresh)
    assert.equal(nonJson.ok, false)
    assert.match(nonJson.msg, /非 JSON/)

    // Case 3: 401 followed by successful refresh -> retries once and succeeds
    const accWithRefresh = auth.addAccount({ id: 'ck2', name: 'WithRef', uid: 'uck2', access: 'stale-tok', refresh: 'ref-ck2', expires: future })
    let calls = 0
    globalThis.fetch = async (url, opts) => {
      calls++
      if (String(url).includes('/token/refresh')) {
        return new Response(JSON.stringify({ code: 0, data: { accessToken: 'fresh-tok', refreshToken: 'ref-ck2-new', expiresIn: 7200 } }), { status: 200 })
      }
      if (opts.headers.authorization === 'Bearer stale-tok') {
        return new Response(apisix401Html, { status: 401, headers: { 'www-authenticate': wwwAuth } })
      }
      return new Response(JSON.stringify({ code: 0, msg: 'OK', data: { today_credit: 25 } }), { status: 200 })
    }
    const okClaim = await auth.claimDailyCheckin(accWithRefresh)
    assert.equal(okClaim.ok, true)
    assert.equal(okClaim.already, false)
    assert.equal(calls, 3)
  } finally {
    globalThis.fetch = origFetch
    auth.clearAccountHealth()
    fs.rmSync(target, { recursive: true, force: true })
    fs.rmSync(legacy, { recursive: true, force: true })
  }
})

test('snapshot: successful fetchCredits preserves existing chat cooldownUntil', async () => {
  const { target, legacy } = setupIsolatedEnv()
  const auth = await import('../lib/host/auth.js')
  const { snapshot, clearSnapshotCache } = await import('../lib/host/snapshot.js')
  auth.clearAccountHealth()
  clearSnapshotCache()
  const origFetch = globalThis.fetch

  try {
    const future = Date.now() + 3600_000
    auth.addAccount({ id: 'sn1', name: 'CooldownKeep', uid: 'usn1', access: 'tok-sn1', expires: future })
    const cooldownTarget = Date.now() + 15 * 60_000
    auth.recordAccountHealth('sn1', { cooldownUntil: cooldownTarget, authExpired: true })

    let fetchCount = 0
    globalThis.fetch = async () => {
      fetchCount++
      return new Response(JSON.stringify({
        code: 0,
        data: {
          SubscriptionPackageName: '体验版',
          IsPaidUser: false,
          Packages: [{ CycleTotalCapacity: 1000, CycleUsedCapacity: 100, CycleRemainCapacity: 900 }],
          CreditGroups: [],
        },
      }), { status: 200 })
    }

    const snap = await snapshot({ mode: 'direct', fallbackMagpie: false, force: true, staggerMs: 0 })
    assert.equal(snap.ok, true)
    assert.equal(fetchCount, 1)
    const health = auth.getAccountHealth('sn1')
    assert.equal(health?.authExpired, false)
    assert.equal(health?.remainingCredits, 900)
    assert.equal(health?.cooldownUntil, cooldownTarget)

    // Non-forced call hits cache without extra upstream fetch
    const cachedSnap = await snapshot({ mode: 'direct', fallbackMagpie: false, staggerMs: 0 })
    assert.equal(cachedSnap.ok, true)
    assert.equal(fetchCount, 1)

    // Forced call bypasses cache and queries upstream again
    await snapshot({ mode: 'direct', fallbackMagpie: false, force: true, staggerMs: 0 })
    assert.equal(fetchCount, 2)
  } finally {
    globalThis.fetch = origFetch
    auth.clearAccountHealth()
    clearSnapshotCache()
    fs.rmSync(target, { recursive: true, force: true })
    fs.rmSync(legacy, { recursive: true, force: true })
  }
})

test('snapshot: realm=global never falls back to CN account when global fails', async () => {
  const { target, legacy } = setupIsolatedEnv()
  const auth = await import('../lib/host/auth.js')
  const { snapshot, clearSnapshotCache } = await import('../lib/host/snapshot.js')
  auth.clearAccountHealth()
  clearSnapshotCache()
  const origFetch = globalThis.fetch

  try {
    const future = Date.now() + 3600_000
    auth.addAccount({ id: 'cn-ok', name: 'CNOk', uid: 'ucn', access: 'tok-cn', domain: 'www.workbuddy.cn', realm: 'cn', expires: future })
    auth.addAccount({ id: 'gl-bad', name: 'GlobalBad', uid: 'ugl', access: 'tok-gl', domain: 'www.workbuddy.ai', realm: 'global', expires: future })

    globalThis.fetch = async (url) => {
      if (String(url).includes('workbuddy.ai')) {
        return new Response(JSON.stringify({ msg: 'revoked' }), { status: 401 })
      }
      return new Response(JSON.stringify({
        code: 0,
        data: {
          SubscriptionPackageName: '体验版',
          IsPaidUser: false,
          Packages: [{ CycleTotalCapacity: 5000, CycleUsedCapacity: 100, CycleRemainCapacity: 4900 }],
          CreditGroups: [],
        },
      }), { status: 200 })
    }

    const snap = await snapshot({ mode: 'direct', fallbackMagpie: false, realm: 'global', force: true, staggerMs: 0 })
    assert.equal(snap.ok, false)
    assert.equal(snap.provider, 'workbuddy-ai')
    assert.equal(snap.label, 'WorkBuddy AI')
    assert.equal(snap.credits, undefined)
  } finally {
    globalThis.fetch = origFetch
    auth.clearAccountHealth()
    clearSnapshotCache()
    fs.rmSync(target, { recursive: true, force: true })
    fs.rmSync(legacy, { recursive: true, force: true })
  }
})
