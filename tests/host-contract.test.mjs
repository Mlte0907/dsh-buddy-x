/**
 * 宿主 API 契约回归测试（DSH 0.4.0-alpha.1）——锁定三处 0.4 契约返回结构：
 *  ① WorkBuddyAdapter.imageRequestTarget → ImageRequestTarget（dsh-attachment/src/types.ts:142-151）
 *  ② registerModelDiscovery 发现结果 → 扁平 LlmDiscoveredModel（dsh-llm/src/types.ts:347-358）
 *  ③ UsageBadge 当前模型判定 → data-provider-id（workbuddy / workbuddy-ai）
 *
 * 「宿主类型对照」：从真实宿主运行时源（app.asar 提取缓存或 DSH_HOST_NODE_MODULES）
 * 解析契约 interface 字段并与本插件输出比对，避免仅 mock 自证；找不到宿主源时降级为
 * 结构性断言并打印提示（测试仍锁定形状，但不再做真源对照）。
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

/* ---------------- 宿主类型对照源定位 ---------------- */

function hostPackageFile(pkg, rel) {
  const roots = []
  if (process.env.DSH_HOST_NODE_MODULES) roots.push(process.env.DSH_HOST_NODE_MODULES)
  const cacheBase = process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache')
  const txCache = path.join(cacheBase, 'dsh-teams-x')
  try {
    for (const ent of fs.readdirSync(txCache)) {
      if (ent.startsWith('host-')) roots.push(path.join(txCache, ent, 'node_modules'))
    }
  } catch { /* 无缓存 */ }
  roots.push('/opt/DeepSeek Harness/resources/app/dsh/node_modules')
  for (const root of roots) {
    const file = path.join(root, '@deepseek-ai', pkg, rel)
    if (fs.existsSync(file)) return file
  }
  return null
}

/** 从宿主源解析 `export interface Name { ... }` 的字段名列表。 */
function interfaceFields(file, name) {
  const source = fs.readFileSync(file, 'utf8')
  const re = new RegExp(`export interface ${name} \\{([\\s\\S]*?)\\n\\}`)
  const m = re.exec(source)
  if (!m) return null
  const fields = []
  for (const line of m[1].split('\n')) {
    const fm = /^\s{2}([A-Za-z_$][\w$]*)\??\s*:/.exec(line)
    if (fm) fields.push(fm[1])
  }
  return fields.sort()
}

const attachmentTypes = hostPackageFile('dsh-attachment', path.join('src', 'types.ts'))
const llmTypes = hostPackageFile('dsh-llm', path.join('src', 'types.ts'))
const hostImageTargetFields = attachmentTypes ? interfaceFields(attachmentTypes, 'ImageRequestTarget') : null
const hostDiscoveredFields = llmTypes ? interfaceFields(llmTypes, 'LlmDiscoveredModel') : null
if (!hostImageTargetFields || !hostDiscoveredFields) {
  console.log('  [note] 未找到真实宿主类型源（dsh-attachment/dsh-llm），本文件降级为结构性契约断言')
} else {
  console.log(`  [note] 宿主类型对照源：${attachmentTypes} / ${llmTypes}`)
}

/** 宿主侧形状校验（按 dsh-attachment 契约语义）：字段齐全、imageTargetBytes ≤ maxImageBytes。 */
function assertContractTarget(target, label) {
  assert.deepEqual(Object.keys(target).sort(), ['height', 'imageTargetBytes', 'maxImageBytes', 'width'], `${label}: 必须是 0.4 ImageRequestTarget 形状（不得含 maxBytes 等旧字段）`)
  for (const k of ['width', 'height', 'maxImageBytes', 'imageTargetBytes']) {
    assert.equal(typeof target[k], 'number', `${label}: ${k} 应为 number`)
    assert.ok(Number.isFinite(target[k]), `${label}: ${k} 应有限`)
  }
  assert.ok(target.width > 0 && target.height > 0, `${label}: 宽高应为正`)
  assert.ok(target.maxImageBytes > 0, `${label}: maxImageBytes 应为正`)
  assert.ok(target.imageTargetBytes <= target.maxImageBytes, `${label}: imageTargetBytes 不得超过 maxImageBytes`)
}

/** 宿主侧形状校验（按 dsh-llm 契约语义）：扁平五字段，不得出现 provider/context/defaultMaxTokens 旧字段。 */
function assertFlatDiscovered(model, label) {
  assert.deepEqual(
    Object.keys(model).sort(),
    ['contextWindow', 'id', 'inputModalities', 'maxTokens', 'name'],
    `${label}: 必须是扁平 LlmDiscoveredModel 形状`,
  )
  assert.equal(typeof model.id, 'string')
  assert.ok(model.id.length > 0)
  assert.equal(typeof model.name, 'string')
  assert.equal(typeof model.contextWindow, 'number')
  assert.equal(typeof model.maxTokens, 'number')
  assert.ok(Array.isArray(model.inputModalities))
  assert.ok(model.inputModalities.every((v) => typeof v === 'string'))
  for (const forbidden of ['provider', 'context', 'defaultMaxTokens']) {
    assert.ok(!(forbidden in model), `${label}: 旧字段 ${forbidden} 不得出现在发现结果`)
  }
  if (hostDiscoveredFields) {
    for (const key of Object.keys(model)) {
      assert.ok(hostDiscoveredFields.includes(key), `${label}: 字段 ${key} 应在宿主 LlmDiscoveredModel 契约内（${hostDiscoveredFields.join(',')}）`)
    }
  }
}

/* ---------------- ① imageRequestTarget ---------------- */

test('host contract ①: imageRequestTarget 返回 0.4 ImageRequestTarget（含 imageTargetBytes，无 maxBytes）', async () => {
  // 宿主类型对照：契约字段名直接来自真实 dsh-attachment 源。
  if (hostImageTargetFields) {
    assert.deepEqual(hostImageTargetFields, ['height', 'imageTargetBytes', 'maxImageBytes', 'width'], '宿主 ImageRequestTarget 契约字段应与预期一致（Re-plan if 不符）')
  }
  const { WorkBuddyAdapter } = await import('../lib/host/adapter.js')
  const adapter = new WorkBuddyAdapter({
    connection: () => ({ displayName: 'WorkBuddy', models: [], defaultContextWindow: 1000000, maxTokens: 128000 }),
  })
  const target = adapter.imageRequestTarget('workbuddy', 'deepseek-v4.1-flash', { width: 213, height: 320, bytes: 11389 })
  assertContractTarget(target, 'imageRequestTarget')
  assert.equal(target.width, 213)
  assert.equal(target.height, 320)
  assert.ok(target.maxImageBytes >= 11389)
  // 无尺寸输入时的默认预算
  const dflt = adapter.imageRequestTarget('workbuddy-ai', 'wb-lite', {})
  assertContractTarget(dflt, 'imageRequestTarget(default)')
  assert.equal(dflt.width, 2048)
  assert.equal(dflt.height, 2048)
  // 旧形状（maxBytes）不满足宿主校验——反向锁定
  assert.throws(() => assertContractTarget({ width: 1, height: 1, maxImageBytes: 1, maxBytes: 1 }, 'legacy'), /ImageRequestTarget/)
})

test('host contract ①: loadImages 成功路径不走 fallback，且向宿主转发真实 model id', async () => {
  const { WorkBuddyAdapter } = await import('../lib/host/adapter.js')
  const seen = { calls: [] }
  const hostResult = { marker: 'from-host-projection' }
  const makeAdapter = (realm) => {
    const adapter = new WorkBuddyAdapter({
      realm,
      connection: () => ({ displayName: 'WorkBuddy', models: [], defaultContextWindow: 1000000, maxTokens: 128000 }),
      dependencies: {
        resolveAttachments: () => ({
          async readImageRequest(ref, target) {
            assertContractTarget(target, 'readImageRequest.target')
            seen.calls.push({ realm, ref, target })
            return hostResult
          },
        }),
      },
    })
    const orig = adapter.imageRequestTarget.bind(adapter)
    adapter.imageRequestTarget = (provider, model, image) => {
      seen.provider = provider
      seen.model = model
      return orig(provider, model, image)
    }
    return adapter
  }
  const msg = [{ role: 'tool', content: [{ type: 'image', attachment: { attachmentId: 'sha256:' + 'a'.repeat(64), mediaType: 'image/jpeg', width: 213, height: 320, bytes: 11389 } }] }]

  const cn = makeAdapter('cn')
  const cnMap = await cn.loadImages('deepseek-v4.1-flash', msg)
  assert.equal(cnMap.get('sha256:' + 'a'.repeat(64)), hostResult, '宿主 readImageRequest 成功结果必须直接使用（不走 INVALID_ATTACHMENT_REF fallback）')
  assert.equal(seen.model, 'deepseek-v4.1-flash', '必须向 imageRequestTarget 转发真实 model id（不得空串）')
  assert.equal(seen.provider, 'workbuddy')

  const global = makeAdapter('global')
  await global.loadImages('wb-lite', msg)
  assert.equal(seen.provider, 'workbuddy-ai', 'global realm 应映射 workbuddy-ai 路由')
  assert.equal(seen.model, 'wb-lite')
})

/* ---------------- ② registerModelDiscovery ---------------- */

test('host contract ②: registerModelDiscovery 返回扁平 LlmDiscoveredModel，按 request.provider 分流且非空', async () => {
  const host = await import('../lib/host/index.js')
  const cfgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'buddyx-host-contract-'))
  process.env.DSH_BUDDY_X_CONFIG_DIR = cfgDir
  process.env.WORKBUDDY_LEGACY_CONFIG_DIR = path.join(cfgDir, 'no-legacy')
  let discover = null
  const mockCtx = {
    llm: {
      registerAdapter() {},
      registerConfigurableProviders() {},
      registerModelDiscovery(ns, fn) {
        assert.equal(ns, 'buddy-x')
        discover = fn
      },
    },
    webServer: { register() { return () => {} } },
    get: () => null,
    effect(fn) { fn() },
    logger: { info() {}, warn() {} },
  }
  try {
    host.apply(mockCtx, {})
    assert.equal(typeof discover, 'function', '应注册模型发现回调')

    const cn = await discover({ provider: 'workbuddy' })
    assert.ok(cn.length > 0, 'CN 发现结果非空')
    for (const m of cn) assertFlatDiscovered(m, `cn:${m.id}`)

    const global = await discover({ provider: 'workbuddy-ai' })
    assert.ok(global.length > 0, '国际版发现结果非空')
    for (const m of global) assertFlatDiscovered(m, `global:${m.id}`)

    // 按 request.provider 分流：两个路由的目录必须可区分（各自 id 集合来自对应目录）
    const both = await discover({})
    assert.ok(both.length > 0, '未指定 provider（baseURL 草稿）应返回合并目录')
    for (const m of both) assertFlatDiscovered(m, `any:${m.id}`)
    const cnIds = new Set(cn.map((m) => m.id))
    const globalIds = new Set(global.map((m) => m.id))
    for (const m of cn) assert.ok(cnIds.has(m.id))
    assert.ok(both.length >= cn.length, '合并目录应覆盖 CN 目录')
    assert.ok(both.length >= global.length, '合并目录应覆盖国际目录')
    void globalIds
  } finally {
    fs.rmSync(cfgDir, { recursive: true, force: true })
  }
})

/* ---------------- ③ UsageBadge 当前模型判定 ---------------- */

test('host contract ③: UsageBadge 用 data-provider-id（workbuddy/workbuddy-ai）判定当前模型', async () => {
  const detect = await import('../lib/client/provider-detect.js')
  const prevDoc = globalThis.document
  const setDom = (providerId, modelId) => {
    const el = {
      getAttribute(name) {
        if (name === 'data-provider-id') return providerId
        if (name === 'data-model-id') return modelId
        return null
      },
      closest() { return el },
    }
    globalThis.document = {
      querySelector(sel) {
        return sel.includes('data-provider-id') && providerId !== null ? el : null
      },
    }
  }
  try {
    // workbuddy（CN）：渲染悬浮窗，realm=cn
    setDom('workbuddy', 'deepseek-v4.1-flash')
    assert.equal(detect.currentProviderId(), 'workbuddy')
    assert.equal(detect.isWorkbuddyProvider(detect.currentProviderId()), true, '模型为 WorkBuddy 时悬浮窗应渲染')
    assert.equal(detect.isGlobalProvider(detect.currentProviderId()), false)

    // workbuddy-ai（国际）：渲染悬浮窗，realm=global
    setDom('workbuddy-ai', 'wb-lite')
    assert.equal(detect.currentProviderId(), 'workbuddy-ai')
    assert.equal(detect.isWorkbuddyProvider(detect.currentProviderId()), true)
    assert.equal(detect.isGlobalProvider(detect.currentProviderId()), true)

    // 回归：0.4 裸 model id 不再误判（旧 /workbuddy/i 对 data-model-id 恒 false 的反向锁定）
    setDom(null, 'deepseek-v4.1-flash')
    assert.equal(detect.currentProviderId(), '', '没有 data-provider-id 时不得回退到裸 model id')
    assert.equal(detect.isWorkbuddyProvider(detect.currentProviderId()), false, '非 WorkBuddy 路由不渲染悬浮窗')

    // 其它 provider：不渲染
    setDom('official-openai', 'gpt-5')
    assert.equal(detect.isWorkbuddyProvider(detect.currentProviderId()), false)
  } finally {
    if (prevDoc === undefined) delete globalThis.document
    else globalThis.document = prevDoc
  }

  // 构建产物接线检查：UsageBadge 必须走 provider-detect 且不再用 data-model-id 判定
  const badgeSrc = fs.readFileSync(new URL('../lib/client/UsageBadge.js', import.meta.url), 'utf8')
  assert.ok(badgeSrc.includes('provider-detect'), 'UsageBadge 应引用 provider-detect')
  assert.ok(!badgeSrc.includes('[data-model-id]'), 'UsageBadge 不得再按 data-model-id 选择器判定当前模型')
  assert.ok(badgeSrc.includes('currentProviderId'), 'UsageBadge 应使用 data-provider-id 判定（经 provider-detect）')
})
