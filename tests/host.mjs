import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Group from '@deepseek-ai/cordis-plugin-group'
import LlmRuntime, { LlmAdapter } from '@deepseek-ai/dsh-llm'
import Sessions from '@deepseek-ai/dsh-session'
import Projections from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import Tools from '@deepseek-ai/dsh-tools'
import * as Native from '@deepseek-ai/dsh-tool-executor-native'
import Agents from '@deepseek-ai/dsh-agent'
import * as Jsonl from '@deepseek-ai/dsh-session-persistence-jsonl'
import Loop from '@deepseek-ai/dsh-agent-loop'
import Presets from '@deepseek-ai/dsh-agent-preset-registry'
import * as bridge from '../lib/index.js'
import { Store } from '../lib/storage.js'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
export class Adapter extends LlmAdapter {
  calls = []
  async listModels(provider) {
    return [{ id: 'chat', provider, name: 'Fixture Chat' }]
  }
  async resolveModel(provider, id) {
    return {
      id,
      provider,
      name: id,
      reasoning: { efforts: [{ id: 'deliberate', name: 'Deliberate' }] },
    }
  }
  async *stream(q) {
    this.calls.push(q)
    const input =
      q.messages
        .filter((m) => m.role === 'user' && m.source?.kind === 'user')
        .flatMap((m) => m.content)
        .filter((b) => b.type === 'text')
        .at(-1)?.text ?? ''
    if (input === 'hold') await delay(10000, undefined, { signal: q.signal })
    if (input === 'slow') await delay(80, undefined, { signal: q.signal })
    const text = 'Reply ' + input
    yield { type: 'block-start', index: 0, blockType: 'text' }
    if (input !== 'block-only') yield { type: 'text-delta', index: 0, text }
    yield { type: 'block-end', index: 0, block: { type: 'text', text } }
    yield {
      type: 'usage',
      usage: { inputTokens: 2, cacheReadTokens: 1, outputTokens: 1 },
    }
    yield {
      type: 'finish',
      reason: { kind: input === 'limited' ? 'max-tokens' : 'stop' },
    }
  }
}
export async function host(dir, options = {}, existingKeys) {
  const bridgeDir = join(dir, 'bridge'),
    db = new Store(bridgeDir)
  const keys = existingKeys ?? {
    alice: db.rotate('alice'),
    bob: db.rotate('bob'),
  }
  db.close()
  const free = createServer()
  await new Promise((r) => free.listen(0, '127.0.0.1', r))
  const port = free.address().port
  await new Promise((r) => free.close(r))
  const ctx = new Context()
  ctx.baseUrl = new URL('./', import.meta.url).href
  await ctx.plugin(Loader)
  ctx.loader.builtins.group = Group
  for (const p of [
    LlmRuntime,
    Sessions,
    Projections,
    SystemPrompt,
    Tools,
    Native,
    Agents,
  ])
    await ctx.plugin(p)
  await ctx.plugin(Jsonl, { root: join(dir, 'native'), compression: 'none' })
  await ctx.plugin(Loop, { agents: [] })
  await ctx.plugin(Presets, { default: 'plain' })
  await ctx.agentPresets.register({ id: 'plain', plugins: [] })
  await ctx.agentPresets.register({ id: 'careful', plugins: [] })
  const adapter = new Adapter()
  ctx.llm.registerAdapter(['fixture'], adapter)
  const handles = []
  ctx.on('agent/created', ({ agent, source }) => {
    handles.push({ agent, source })
  })
  const plugin = await ctx.plugin(bridge, {
    dataDir: bridgeDir,
    port,
    defaultModel: 'fixture/chat',
    ...options,
  })
  const url = 'http://127.0.0.1:' + port
  async function request(
    path,
    { method = 'GET', client = 'alice', body, headers = {} } = {},
  ) {
    return fetch(url + path, {
      method,
      headers: {
        authorization: 'Bearer ' + (keys[client] ?? 'invalid'),
        'content-type': 'application/json',
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  }
  const chat = (messages, extra = {}, headers = {}) =>
    request('/v1/chat/completions', {
      method: 'POST',
      body: { messages, ...extra },
      headers,
    })
  return {
    ctx,
    plugin,
    request,
    chat,
    url,
    keys,
    adapter,
    handles,
    close: () => ctx.fiber.dispose(),
  }
}
