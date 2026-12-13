import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { host } from './host.mjs'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
const u = (content) => ({ role: 'user', content }),
  a = (content) => ({ role: 'assistant', content })
const managed = { context_mode: 'managed', session_id: 's' }
async function fixture(t, opts = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'bridge-test-'))
  const h = await host(dir, opts)
  t.after(async () => {
    await h.close()
    await rm(dir, { recursive: true, force: true })
  })
  return h
}
async function ok(input) {
  const r = await input,
    b = await r.json()
  assert.ok(r.ok, JSON.stringify(b))
  return b
}
test('one-shot uses native options, cache-inclusive usage and never creates a session', async (t) => {
  const h = await fixture(t)
  const r = await ok(
    h.chat([{ role: 'system', content: 'system' }, a('example'), u('hello')], {
      reasoning_effort: 'deliberate',
      temperature: 0.2,
      max_tokens: 42,
      stop: 'END',
    }),
  )
  assert.equal(r.choices[0].message.content, 'Reply hello')
  assert.deepEqual(r.usage, {
    prompt_tokens: 3,
    completion_tokens: 1,
    total_tokens: 4,
  })
  const q = h.adapter.calls[0]
  assert.equal(q.temperature, 0.2)
  assert.deepEqual(q.stop, ['END'])
  assert.equal(q.maxTokens, 42)
  assert.equal(q.reasoningEffort, 'deliberate')
  assert.equal(h.handles.length, 0)
  assert.equal((await h.ctx.sessionPersistence.list()).length, 0)
})
test('SSE chunks share an id and finish before DONE in both modes', async (t) => {
  const h = await fixture(t)
  for (const mode of ['none', 'managed']) {
    const r = await h.chat([u('hello')], { stream: true, context_mode: mode })
    const wire = await r.text()
    assert.equal(r.status, 200, wire)
    assert.match(r.headers.get('content-type'), /text\/event-stream/)
    const frames = wire
      .trim()
      .split('\n\n')
      .map((f) => f.slice(6))
    assert.equal(frames.pop(), '[DONE]')
    const cs = frames.map(JSON.parse)
    assert.equal(cs[0].choices[0].delta.role, 'assistant')
    assert.equal(cs.at(-1).choices[0].finish_reason, 'stop', wire)
    assert.equal(
      cs.map((c) => c.choices[0].delta.content).join(''),
      'Reply hello',
    )
    assert.ok(
      cs.every(
        (c) => c.id === cs[0].id && c.object === 'chat.completion.chunk',
      ),
    )
  }
})
test('managed imports initial history, applies preset and extends only the verified prefix', async (t) => {
  const h = await fixture(t)
  const initial = [
    { role: 'system', content: 'literal {{abc}}' },
    u('previous'),
    a('prior answer'),
    u('hello'),
  ]
  const q = {
    ...managed,
    agent_preset: 'careful',
    reasoning_effort: 'deliberate',
    max_tokens: 20,
  }
  const r = await ok(h.chat(initial, q))
  assert.equal(h.handles[0].agent.session.header.agentPreset, 'careful')
  assert.equal(h.adapter.calls[0].maxTokens, 20)
  assert.equal(h.adapter.calls[0].reasoningEffort, 'deliberate')
  const next = [...initial, r.choices[0].message, u('next')]
  await ok(h.chat(next, q))
  assert.equal(h.handles.length, 1)
  const texts = h.adapter.calls
    .at(-1)
    .messages.flatMap((m) => m.content)
    .map((b) => b.text)
  assert.equal(texts.filter((s) => s === 'hello').length, 1)
  assert.equal(texts.filter((s) => s === 'prior answer').length, 1)
  assert.ok(texts.some((s) => s?.includes('literal {{abc}}')))
  assert.equal((await h.chat([u('edited')], q)).status, 409)
  assert.equal(
    (
      await h.chat([...next, a('Reply next'), u('again')], {
        ...q,
        agent_preset: 'plain',
      })
    ).status,
    409,
  )
})
test('same external id has independent owners and management permissions', async (t) => {
  const h = await fixture(t)
  await ok(h.chat([u('private')], managed))
  for (const [method, tail] of [
    ['GET', ''],
    ['GET', '/messages'],
    ['POST', '/cancel'],
    ['POST', '/reset'],
    ['DELETE', ''],
  ]) {
    assert.equal(
      (await h.request('/v1/sessions/s' + tail, { method, client: 'bob' }))
        .status,
      404,
    )
  }
  assert.deepEqual(
    (await ok(h.request('/v1/sessions', { client: 'bob' }))).data,
    [],
  )
  await ok(
    h.request('/v1/sessions', {
      method: 'POST',
      client: 'bob',
      body: { session_id: 's' },
    }),
  )
  assert.equal(h.handles.length, 2)
})
test('idle eviction and fresh Host instance restore the persisted session and receipt', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'bridge-restart-'))
  let h = await host(dir, { idleMs: 30 })
  t.after(async () => {
    await h.close()
    await rm(dir, { recursive: true, force: true })
  })
  const header = { 'idempotency-key': 'first' }
  const reply = await ok(h.chat([u('first')], managed, header))
  await delay(120)
  assert.equal((await ok(h.request('/v1/sessions/s'))).status, 'released')
  const history = [u('first'), reply.choices[0].message, u('second')]
  const second = await ok(h.chat(history, managed))
  assert.equal(h.handles.at(-1).source, 'resume')
  await h.close()
  h = await host(dir)
  assert.equal((await ok(h.chat([u('first')], managed, header))).id, reply.id)
  assert.equal(h.adapter.calls.length, 0)
  assert.equal((await h.chat([u('changed')], managed, header)).status, 409)
  await ok(h.chat([...history, second.choices[0].message, u('third')], managed))
  assert.equal(h.handles[0].source, 'resume')
})
test('same-session concurrency serializes, independent sessions progress, cancel fences partial history', async (t) => {
  const h = await fixture(t)
  const p1 = h.chat([u('hold')], managed)
  for (let i = 0; !h.adapter.calls.length && i < 100; i++) await delay(5)
  const queued = h.chat([u('wrong')], managed)
  await ok(h.chat([u('ok')], { ...managed, session_id: 'other' }))
  await ok(h.request('/v1/sessions/s/cancel', { method: 'POST' }))
  assert.equal((await p1).status, 409)
  assert.equal((await queued).status, 409)
  assert.equal(h.handles[0].agent.status, 'idle')
  await ok(h.request('/v1/sessions/s/reset', { method: 'POST' }))
  await ok(h.chat([u('fresh')], managed))
  await ok(h.request('/v1/sessions/s', { method: 'DELETE' }))
  assert.equal((await h.request('/v1/sessions/s')).status, 404)
})
test('concurrent idempotent retries submit one native turn', async (t) => {
  const h = await fixture(t)
  const replies = await Promise.all(
    [1, 2, 3].map(() =>
      ok(h.chat([u('slow')], managed, { 'idempotency-key': 'once' })),
    ),
  )
  assert.equal(new Set(replies.map((r) => r.id)).size, 1)
  assert.equal(h.adapter.calls.length, 1)
})
test('validation, authorization, model capabilities, headers and limits', async (t) => {
  const h = await fixture(t, { requestsPerMinute: 10, bodyBytes: 256 })
  assert.equal(
    (await h.request('/v1/models', { client: 'invalid' })).status,
    401,
  )
  const models = await ok(h.request('/v1/models'))
  assert.equal(models.data[0].id, 'fixture/chat')
  assert.equal(
    (await ok(h.request('/v1/agent-presets'))).data.find(
      (p) => p.id === 'plain',
    ).is_default,
    true,
  )
  for (const extra of [
    { tools: [] },
    { reasoning_effort: 'guessed' },
    { agent_preset: 'plain' },
    { temperature: 1, ...managed },
  ]) {
    const r = await h.chat([u('x')], extra)
    assert.equal(r.status, 400)
    const { error } = await r.json()
    assert.ok(error.message && error.type && error.code && error.param)
  }
  assert.equal((await h.chat([u('x'.repeat(400))])).status, 413)
  assert.equal(
    (
      await h.chat(
        [u('ok')],
        { context_mode: 'none' },
        { 'x-context-mode': 'managed', 'x-session-id': 'header' },
      )
    ).headers.get('x-session-id'),
    'header',
  )
  assert.equal(
    (
      await h.request('/health', {
        headers: { Origin: 'https://elsewhere.invalid' },
      })
    ).status,
    403,
  )
  for (let i = 0; i < 3; i++) await h.request('/v1/models')
  assert.equal((await h.request('/v1/models')).status, 429)
})

test('automatic session ID is returned and an opened session resumes with imported context', async (t) => {
  const h = await fixture(t)
  const first = [u('a'), a('b'), u('c')]
  const r = await h.chat(first, { context_mode: 'managed' })
  const id = r.headers.get('x-session-id')
  assert.ok(id)
  const reply = await ok(r)
  await ok(h.request('/v1/sessions/' + id + '/close', { method: 'POST' }))
  const log = (await ok(h.request('/v1/sessions/' + id + '/messages'))).data
  assert.deepEqual(log, [...first, reply.choices[0].message])
  await ok(
    h.chat([...log, u('restored')], {
      context_mode: 'managed',
      session_id: id,
    }),
  )
  assert.equal(h.handles.at(-1).source, 'resume')
})
test('capacity applies to handles, closed mappings remain accessible', async (t) => {
  const h = await fixture(t, { maxAgents: 1 })
  await ok(h.chat([u('one')], managed))
  const limited = await h.chat([u('two')], { ...managed, session_id: 'other' })
  assert.equal(limited.status, 429)
  await ok(h.request('/v1/sessions/s/close', { method: 'POST' }))
  await ok(h.chat([u('two')], { ...managed, session_id: 'other' }))
  assert.equal((await ok(h.request('/v1/sessions/s'))).status, 'released')
})
test('timeouts cancel the native request and return a request identifier', async (t) => {
  const h = await fixture(t, { timeoutMs: 100 })
  const r = await h.chat([u('hold')], managed)
  assert.equal(r.status, 504)
  assert.ok(r.headers.get('x-request-id'))
  assert.equal((await r.json()).error.code, 'request_timeout')
  await h.handles[0].agent.whenIdle()
  assert.equal(h.handles[0].agent.status, 'idle')
})
test('missing deltas and length finishes map in both modes', async (t) => {
  const h = await fixture(t)
  for (const context_mode of ['managed', 'none']) {
    for (const input of ['limited', 'block-only']) {
      const r = await ok(h.chat([u(input)], { context_mode }))
      assert.equal(r.choices[0].message.content, 'Reply ' + input)
      assert.equal(
        r.choices[0].finish_reason,
        input === 'limited' ? 'length' : 'stop',
      )
    }
  }
})
test('key rotation revokes old key while preserving the owner namespace', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'bridge-key-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const { Store } = await import('../lib/storage.js')
  const db = new Store(dir)
  try {
    const old = db.rotate('factory-a'),
      newKey = db.rotate('factory-a')
    assert.throws(() => db.authenticate('Bearer ' + old), {
      code: 'invalid_api_key',
    })
    assert.equal(db.authenticate('Bearer ' + newKey), 'factory-a')
    assert.deepEqual(db.clients(), ['factory-a'])
    assert.throws(() => new Store(dir))
  } finally {
    db.close()
  }
})
test('separate Host processes resume clean history and fence a crash in the middle of a turn', async (t) => {
  const { fork } = await import('node:child_process')
  const { once } = await import('node:events')
  const { Store } = await import('../lib/storage.js')
  const dir = await mkdtemp(join(tmpdir(), 'bridge-process-'))
  const db = new Store(join(dir, 'bridge')),
    key = db.rotate('client')
  db.close()
  let child, url
  async function boot() {
    child = fork(new URL('./host-process.mjs', import.meta.url), [dir], {
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    })
    ;[{ url }] = await once(child, 'message')
  }
  async function stop(crash = false) {
    if (!child || child.exitCode !== null || child.signalCode !== null) return
    const end = once(child, 'exit')
    if (crash) child.kill('SIGKILL')
    else child.send('stop')
    await end
  }
  t.after(async () => {
    await stop()
    await rm(dir, { recursive: true, force: true })
  })
  const req = (p, method, body) =>
    fetch(url + p, {
      method,
      headers: {
        authorization: 'Bearer ' + key,
        'content-type': 'application/json',
      },
      body: body && JSON.stringify(body),
    })
  const chat = (messages) =>
    req('/v1/chat/completions', 'POST', { ...managed, messages })
  await boot()
  const first = await ok(chat([u('before')]))
  await stop()
  await boot()
  const history = [u('before'), first.choices[0].message, u('after')]
  const second = await ok(chat(history))
  const pending = chat([
    ...history,
    second.choices[0].message,
    u('hold'),
  ]).catch(() => undefined)
  let status
  for (let i = 0; i < 100 && status !== 'running'; i++) {
    status = (await ok(req('/v1/sessions/s', 'GET'))).status
    await delay(5)
  }
  assert.equal(status, 'running')
  await stop(true)
  await pending
  await boot()
  assert.equal((await chat([u('unsafe retry')])).status, 409)
  await ok(req('/v1/sessions/s/reset', 'POST'))
  await ok(chat([u('fresh')]))
})

test('explicit empty session can adopt a supplied transcript and retain its external ID', async (t) => {
  const h = await fixture(t)
  await ok(
    h.request('/v1/sessions', {
      method: 'POST',
      body: { session_id: 's', agent_preset: 'careful' },
    }),
  )
  const first = [
    { role: 'system', content: 'literal policy' },
    u('earlier'),
    a('remember'),
    u('today'),
  ]
  await ok(h.chat(first, managed))
  await ok(h.request('/v1/sessions/s/close', { method: 'POST' }))
  const history = (await ok(h.request('/v1/sessions/s/messages'))).data
  await ok(h.chat([...history, u('tomorrow')], managed))
  assert.equal(h.handles.at(-1).agent.session.header.agentPreset, 'careful')
})

test('rc.5 rejects history extended directly through the native Agent', async (t) => {
  const h = await fixture(t)
  const initial = u('bridge turn')
  const result = await ok(h.chat([initial], managed))
  const { agent } = h.handles[0]
  agent.followup(createUserMessage({
    source: { kind: 'user' },
    content: [{ type: 'text', text: 'outside the bridge' }],
  }))
  await agent.whenIdle()
  const response = await h.chat(
    [initial, result.choices[0].message, u('next bridge turn')],
    managed,
  )
  assert.equal(response.status, 409)
  const { error } = await response.json()
  assert.match(error.message, /native history changed/i)
})

test('desktop history can resolve managed sessions after release and resume', async (t) => {
  const h = await fixture(t)
  await ok(h.chat([u('hello')], managed))
  const { id, cwd } = h.handles[0].agent.session.header
  assert.ok(cwd && (await import('node:path')).isAbsolute(cwd))
  assert.ok((await (await import('node:fs/promises')).stat(cwd)).isDirectory())
  await ok(h.request('/v1/sessions/s/close', { method: 'POST' }))
  const stored = (await h.ctx.sessionPersistence.list()).find(s => s.header.id === id)
  assert.equal(stored.header.cwd, cwd)
  await ok(h.chat([u('hello'), a('Reply hello'), u('again')], managed))
  assert.equal(h.handles.at(-1).agent.session.header.cwd, cwd)
  await ok(h.request('/v1/sessions', { method: 'POST', client: 'bob', body: { session_id: 's' } }))
  assert.notEqual(h.handles.at(-1).agent.session.header.cwd, cwd)
})
