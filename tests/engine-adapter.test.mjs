import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

test('engine: shapeMessages wraps custom system prompt into <instructions>', async () => {
  const { shapeMessages } = await import('../lib/host/engine.js')
  const out = shapeMessages([
    { role: 'developer', content: 'Rule A' },
    { role: 'system', content: 'Rule B' },
    { role: 'user', content: 'Hello' },
  ])
  assert.equal(out[0].role, 'system')
  assert.equal(out[0].content, 'You are a helpful assistant.')
  assert.equal(out[1].role, 'user')
  assert.match(out[1].content, /<instructions>\nRule A\n\nRule B\n<\/instructions>\n\nHello/)
})

test('engine: parseReset parses CN, EN, and JSON reset timestamps', async () => {
  const { parseReset } = await import('../lib/host/engine.js')
  assert.equal(parseReset('额度将在 2026-12-25 08:30:00 重置'), Date.parse('2026-12-25T08:30:00+08:00'))
  assert.equal(parseReset('rate limit will reset at 2026-12-25T10:00:00'), Date.parse('2026-12-25T10:00:00+08:00'))
  assert.equal(parseReset('{"reset_at":1798156800}'), 1798156800 * 1000)
  assert.equal(parseReset('no date here'), null)
})

test('engine: readSSE parses data frames and stops on [DONE]', async () => {
  const { readSSE } = await import('../lib/host/engine.js')
  const raw = 'event: message\ndata: {"a":1}\n\ndata: {"a":2}\n\ndata: [DONE]\n\ndata: {"a":3}\n'
  const stream = new ReadableStream({
    start(ctrl) {
      ctrl.enqueue(new TextEncoder().encode(raw))
      ctrl.close()
    },
  })
  const items = []
  for await (const p of readSSE(stream)) items.push(p)
  assert.deepEqual(items, ['{"a":1}', '{"a":2}', '[DONE]'])
})

test('engine: streamChatRaw fails over on 429 and pins window.json', async () => {
  const cfgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'buddyx-eng-'))
  process.env.DSH_BUDDY_X_CONFIG_DIR = cfgDir
  process.env.WORKBUDDY_LEGACY_CONFIG_DIR = path.join(cfgDir, 'no-legacy')
  const auth = await import('../lib/host/auth.js')
  const engine = await import('../lib/host/engine.js')

  const future = Date.now() + 3600_000
  auth.addAccount({ id: 'a1', name: 'One', uid: 'u1', access: 'tok1', expires: future })
  auth.addAccount({ id: 'a2', name: 'Two', uid: 'u2', access: 'tok2', expires: future })

  const origFetch = globalThis.fetch
  const seenAuth = []
  globalThis.fetch = async (_url, opts) => {
    seenAuth.push(opts.headers.authorization)
    if (seenAuth.length === 1) {
      return new Response('将在 2027-01-01 00:00:00 恢复', { status: 429 })
    }
    const body = 'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n'
    return new Response(body, { status: 200 })
  }

  try {
    const out = []
    for await (const p of engine.streamChatRaw({ model: 'workbuddy/deepseek-v4.1-flash', messages: [{ role: 'user', content: 'hi' }] })) {
      out.push(p)
    }
    assert.deepEqual(seenAuth, ['Bearer tok1', 'Bearer tok2'])
    assert.ok(out.includes('[DONE]'))
    const win = JSON.parse(fs.readFileSync(path.join(cfgDir, 'window.json'), 'utf8'))
    assert.equal(win.resetAt, Date.parse('2027-01-01T00:00:00+08:00'))
  } finally {
    globalThis.fetch = origFetch
    fs.rmSync(cfgDir, { recursive: true, force: true })
  }
})

test('adapter: translates reasoning, text, tool-call, usage, finish and degrades broken images', async () => {
  const { WorkBuddyAdapter } = await import('../lib/host/adapter.js')
  let imageErrors = 0
  const adapter = new WorkBuddyAdapter({
    connection: () => ({
      displayName: 'WorkBuddy',
      models: [{ id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: ['text', 'image'] }],
      defaultContextWindow: 1000000,
      maxTokens: 128000,
    }),
    dependencies: {
      resolveAttachments: () => ({
        async readImageRequest() { throw new Error('disk miss') },
      }),
    },
    onImageError: () => { imageErrors++ },
    streamFn: async function* () {
      yield JSON.stringify({ choices: [{ delta: { reasoning_content: 'think...' } }] })
      yield JSON.stringify({ choices: [{ delta: { content: 'hi ' } }] })
      yield JSON.stringify({ choices: [{ delta: { content: 'world' } }] })
      yield JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_1', function: { name: 'sum', arguments: '{"a":' } }] } }] })
      yield JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '1}' } }] }, finish_reason: 'tool_calls' }], usage: { prompt_tokens: 100, prompt_tokens_details: { cached_tokens: 20 }, completion_tokens: 15 } })
      yield '[DONE]'
    },
  })

  const events = []
  for await (const ev of adapter.stream({
    model: 'deepseek-v4.1-flash',
    messages: [{ role: 'user', content: [{ type: 'text', text: 'check' }, { type: 'image', attachment: { attachmentId: 'img-1' } }] }],
  })) {
    events.push(ev)
  }

  assert.equal(imageErrors, 1)
  assert.ok(events.some((e) => e.type === 'reasoning-delta' && e.text === 'think...'))
  assert.ok(events.some((e) => e.type === 'text-delta' && e.text === 'hi '))
  assert.ok(events.some((e) => e.type === 'block-end' && e.block.type === 'tool-call' && e.block.arguments === '{"a":1}'))
  const usage = events.find((e) => e.type === 'usage')
  assert.deepEqual(usage.usage, { inputTokens: 80, outputTokens: 15, cacheReadTokens: 20 })
  const finish = events.find((e) => e.type === 'finish')
  assert.deepEqual(finish.reason, { kind: 'tool-calls' })
})

test('engine: streamChatRaw routes global account to workbuddy.ai with WorkBuddy AI UA', async () => {
  const { streamChatRaw } = await import('../lib/host/engine.js')
  const origFetch = globalThis.fetch
  let seenUrl = ''
  let seenHeaders = null
  globalThis.fetch = async (url, opts) => {
    seenUrl = String(url)
    seenHeaders = opts.headers
    return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n', { status: 200 })
  }
  try {
    const out = []
    for await (const p of streamChatRaw({
      model: 'gpt-6-sol',
      messages: [{ role: 'user', content: 'hi' }],
      auth: { id: 'g1', name: 'G', uid: 'ug1', access: 'gtok', refresh: '', expires: Date.now() + 3600_000, refreshExpiresAt: 0, domain: 'www.workbuddy.ai', realm: 'global', tokenType: 'Bearer' },
    })) {
      out.push(p)
    }
    assert.equal(seenUrl, 'https://www.workbuddy.ai/v2/chat/completions')
    assert.match(seenHeaders['user-agent'], /WorkBuddy AI/)
    assert.equal(seenHeaders['x-domain'], 'www.workbuddy.ai')
    assert.equal(seenHeaders.origin, 'https://www.workbuddy.ai')
    assert.equal(seenHeaders['x-codebuddy-request'], '1')
    assert.equal(seenHeaders['x-client-product'], 'workbuddy-ai')
    assert.equal(seenHeaders['x-no-enterprise-id'], '1')
    assert.match(seenHeaders['x-conversation-id'], /^[0-9a-f]{32}$/)
    assert.match(seenHeaders['x-conversation-request-id'], /^[0-9a-f]{32}$/)
    assert.match(seenHeaders['x-conversation-message-id'], /^[0-9a-f]{32}$/)
    assert.match(seenHeaders['x-machine-id'], /^[0-9a-f]{32}$/)
    assert.match(seenHeaders['x-session-id'], /^[0-9a-f]{32}$/)
    assert.ok(out.includes('[DONE]'))
  } finally {
    globalThis.fetch = origFetch
  }
})

test('engine: streamChatRaw cools down and fails over on 403/11140 account restriction', async () => {
  const cfgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'buddyx-11140-'))
  process.env.DSH_BUDDY_X_CONFIG_DIR = cfgDir
  process.env.WORKBUDDY_LEGACY_CONFIG_DIR = path.join(cfgDir, 'no-legacy')
  const auth = await import('../lib/host/auth.js')
  const engine = await import('../lib/host/engine.js')
  auth.clearAccountHealth()

  const future = Date.now() + 3600_000
  auth.addAccount({ id: 'r1', name: 'Restricted', uid: 'ur1', access: 'tok-r1', domain: 'www.workbuddy.ai', realm: 'global', expires: future })
  auth.addAccount({ id: 'r2', name: 'Healthy', uid: 'ur2', access: 'tok-r2', domain: 'www.workbuddy.ai', realm: 'global', expires: future })

  const origFetch = globalThis.fetch
  const seen = []
  globalThis.fetch = async (_url, opts) => {
    seen.push(opts.headers.authorization)
    if (opts.headers.authorization === 'Bearer tok-r1') {
      return new Response('{"code":11140,"msg":"request illegal"}', { status: 403 })
    }
    return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n', { status: 200 })
  }
  try {
    const out = []
    for await (const p of engine.streamChatRaw({ model: 'gpt-6-luna', realm: 'global', messages: [{ role: 'user', content: 'hi' }] })) {
      out.push(p)
    }
    assert.deepEqual(seen, ['Bearer tok-r1', 'Bearer tok-r2'])
    assert.ok(out.includes('[DONE]'))
    assert.ok((auth.getAccountHealth('r1')?.cooldownUntil || 0) > Date.now())
  } finally {
    globalThis.fetch = origFetch
    auth.clearAccountHealth()
    fs.rmSync(cfgDir, { recursive: true, force: true })
  }
})

test('adapter: forwards tool/read_image attachments after adjacent tool messages', async () => {
  const { WorkBuddyAdapter } = await import('../lib/host/adapter.js')
  let capturedMessages = null
  const adapter = new WorkBuddyAdapter({
    connection: () => ({
      displayName: 'WorkBuddy',
      models: [{ id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: ['text', 'image'] }],
      defaultContextWindow: 1000000,
      maxTokens: 128000,
    }),
    dependencies: {
      resolveAttachments: () => ({
        async readImageRequest(ref) {
          return { mediaType: ref.mediaType || 'image/png', data: Buffer.from('fake-img-bytes') }
        },
      }),
    },
    streamFn: async function* (opts) {
      capturedMessages = opts.messages
      yield JSON.stringify({ choices: [{ delta: { content: 'saw image' }, finish_reason: 'stop' }] })
      yield '[DONE]'
    },
  })

  for await (const _ev of adapter.stream({
    model: 'deepseek-v4.1-flash',
    messages: [
      { role: 'user', content: [{ type: 'text', text: '看看这张图' }] },
      {
        role: 'assistant',
        content: [
          { type: 'tool-call', id: 'c1', name: 'read_image', arguments: '{"file_path":"a.png"}' },
          { type: 'tool-call', id: 'c2', name: 'bash', arguments: '{"command":"md5 a.png"}' },
        ],
      },
      {
        role: 'tool',
        toolCallId: 'c1',
        content: [
          { type: 'text', text: '<type>image</type>' },
          { type: 'image', attachment: { attachmentId: 'sha256:abc', mediaType: 'image/jpeg' } },
        ],
      },
      {
        role: 'tool',
        toolCallId: 'c2',
        content: [{ type: 'text', text: 'MD5 = abc' }],
      },
    ],
  })) {
    // consume stream
  }

  assert.ok(Array.isArray(capturedMessages))
  // assistant -> tool(c1) -> tool(c2) -> user([Tool image output], image_url)
  assert.deepEqual(capturedMessages.map((m) => m.role), ['user', 'assistant', 'tool', 'tool', 'user'])
  assert.equal(capturedMessages[2].tool_call_id, 'c1')
  assert.equal(capturedMessages[3].tool_call_id, 'c2')
  const imgMsg = capturedMessages[4]
  assert.ok(Array.isArray(imgMsg.content))
  assert.equal(imgMsg.content[1].type, 'image_url')
  assert.equal(imgMsg.content[1].image_url.url, `data:image/jpeg;base64,${Buffer.from('fake-img-bytes').toString('base64')}`)
})

test('adapter: imageRequestTarget supplies maxImageBytes+imageTargetBytes and loadImages falls back on projection failure', async () => {
  const { WorkBuddyAdapter } = await import('../lib/host/adapter.js')
  const dshHome = fs.mkdtempSync(path.join(os.tmpdir(), 'buddyx-dshhome-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = dshHome
  const hash = 'a'.repeat(64)
  const objDir = path.join(dshHome, 'attachments', 'v1', 'objects', hash.slice(0, 2))
  fs.mkdirSync(objDir, { recursive: true })
  const payload = Buffer.from('local-jpeg-bytes')
  fs.writeFileSync(path.join(objDir, hash), payload)

  let seenTarget = null
  const adapter = new WorkBuddyAdapter({
    connection: () => ({ displayName: 'WorkBuddy', models: [], defaultContextWindow: 1000000, maxTokens: 128000 }),
    dependencies: {
      resolveAttachments: () => ({
        async readImageRequest(_ref, target) {
          seenTarget = target
          throw new Error('projection failed')
        },
      }),
    },
  })

  try {
    const map = await adapter.loadImages('deepseek-v4.1-flash', [
      { role: 'tool', content: [{ type: 'image', attachment: { attachmentId: `sha256:${hash}`, mediaType: 'image/jpeg', width: 213, height: 320, bytes: 11389 } }] },
    ])
    assert.ok(seenTarget && seenTarget.maxImageBytes >= 11389)
    assert.deepEqual(Object.keys(seenTarget).sort(), ['height', 'imageTargetBytes', 'maxImageBytes', 'width'], 'target 必须是 0.4 ImageRequestTarget 形状')
    assert.ok(seenTarget.imageTargetBytes <= seenTarget.maxImageBytes, 'imageTargetBytes 不得超过 maxImageBytes')
    const loaded = map.get(`sha256:${hash}`)
    assert.ok(loaded)
    assert.deepEqual(loaded.data, payload)
    assert.equal(loaded.mediaType, 'image/jpeg')
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    fs.rmSync(dshHome, { recursive: true, force: true })
  }
})
