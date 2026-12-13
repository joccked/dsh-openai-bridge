import type { Context } from '@deepseek-ai/cordis'
import type { AgentHandle, ModelSelection } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { type SessionId } from '@deepseek-ai/dsh-session'
import { brandString } from '@deepseek-ai/dsh-brand'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Options } from '../config.js'
import { Store, digest, type Session, type Summary } from '../storage.js'
import {
  ApiError,
  conflict,
  invalid,
  type Chat,
  type Message,
  type Emit,
  type Result,
} from '../openai/protocol.js'
import { select, modelId } from '../openai/catalog.js'
import { fingerprint, historySeed, suffix } from './history.js'
import { userMessage } from '../openai/one-shot.js'
import { runTurn } from './turn.js'
type SelectionInput = Pick<
  Chat,
  'model' | 'agent_preset' | 'reasoning_effort' | 'max_tokens'
>
export class Manager {
  private handles = new Map<string, AgentHandle>()
  private locks = new Map<string, Promise<unknown>>()
  private attached = new Map<string, Session>()
  private pending = 0
  private active = new Map<string, AbortController>()
  private stopping = false
  constructor(
    private ctx: Context,
    readonly store: Store,
    private options: () => Options,
    private workspaceRoot: string,
  ) {}
  get count() {
    return this.handles.size
  }
  async exclusive<T>(
    client: string,
    id: string,
    task: () => Promise<T>,
  ): Promise<T> {
    if (this.stopping)
      throw new ApiError(503, 'stopping', 'Bridge is shutting down.')
    const key = JSON.stringify([client, id])
    const prior = this.locks.get(key) ?? Promise.resolve()
    const run = prior.catch(() => {}).then(task)
    this.locks.set(key, run)
    try {
      return await run
    } finally {
      if (this.locks.get(key) === run) this.locks.delete(key)
    }
  }
  describe(s: Summary) {
    return {
      id: s.id,
      client_id: s.client,
      model: s.model,
      agent_preset: s.preset ?? null,
      reasoning_effort: s.effort ?? null,
      created_at: s.createdAt,
      last_active_at: s.lastActiveAt,
      status: this.active.has(s.native)
        ? 'running'
        : s.dirty
          ? 'conflict'
          : this.handles.has(s.native)
            ? 'idle'
            : 'released',
    }
  }
  private async handle(
    s: Session,
    fresh: boolean,
    route: ModelSelection,
    signal?: AbortSignal,
    prefix: Message[] = [],
  ) {
    const id = brandString<SessionId>(s.native)
    const existing = this.handles.get(id)
    if (existing && this.ctx.agents.get(id)?.id === existing.agent.id)
      return existing
    if (existing) conflict('Owned agent handle is no longer registered.')
    if (this.ctx.agents.get(id))
      conflict('The native session has a different live owner.')
    if (this.handles.size + this.pending >= this.options().maxAgents)
      throw new ApiError(
        429,
        'agent_limit',
        'Active agent limit reached. Close an idle agent or retry later.',
      )
    this.pending++
    try {
      const setup = async (scope: Context) => {
        if (s.preset) await this.ctx.agentPresets.mount(scope, s.preset)
        if (s.system)
          scope.effect(() =>
            scope.systemPrompt.section({
              name: 'openai-bridge.system',
              order: 1000,
              text: s.system,
              interpolate: false,
            }),
          )
      }
      const args = {
        setup,
        signal,
        agentOptions: { ...route, maxTokens: s.maxTokens },
      }
      // Desktop history and list controllers require an absolute cwd in the native header.
      const cwd = join(this.workspaceRoot, digest(s.client))
      await mkdir(cwd, { recursive: true, mode: 0o700 })
      const h = fresh
        ? await this.ctx.agents.create({
            ...args,
            sessionId: id,
            seed: historySeed(prefix),
            meta: { cwd, agentPreset: s.preset },
          })
        : await this.ctx.agents.resume({ ...args, resumeSessionId: id })
      this.handles.set(id, h)
      this.attached.set(id, s)
      return h
    } finally {
      this.pending--
    }
  }
  private async route(q: SelectionInput, s?: Session, signal?: AbortSignal) {
    const config = this.options()
    const model = q.model ?? s?.model ?? config.defaultModel
    const effort =
      q.reasoning_effort ??
      (s?.model === model
        ? s.effort
        : model === config.defaultModel
          ? config.defaultEffort
          : undefined)
    return select(this.ctx, model, effort, signal)
  }
  async create(
    client: string,
    id: string,
    q: SelectionInput,
    signal?: AbortSignal,
    old?: Session,
    system = '',
    prefix: Message[] = [],
  ) {
    if (!old && this.store.find(client, id))
      throw new ApiError(409, 'session_exists', 'Session already exists.')
    const route = await this.route(q, old, signal)
    const preset =
      q.agent_preset ??
      old?.preset ??
      (this.options().defaultPreset || this.ctx.agentPresets.defaultId)
    if (preset) {
      const found = (await this.ctx.agentPresets.list()).find(
        (x) => x.id === preset,
      )
      if (!found || found.broken)
        invalid('agent_preset', 'Preset is unavailable.')
    }
    signal?.throwIfAborted()
    const now = Date.now()
    const s: Session = {
      client,
      id,
      native: 'bridge-' + randomUUID(),
      model: modelId(route.provider, route.model),
      effort: route.reasoningEffort,
      preset,
      maxTokens: q.max_tokens ?? old?.maxTokens,
      createdAt: now,
      lastActiveAt: now,
      system,
      messages: [],
      fingerprints: [],
      seq: 0,
      dirty: prefix.length > 0,
    }
    const h = await this.handle(s, true, route, signal, prefix)
    try {
      h.agent.model.select(route)
      await this.ctx.sessions.flush(h.agent.session)
      s.seq = h.agent.session.seq
      if (old) this.store.replace(old, s)
      else this.store.save(s)
      return s
    } catch (e) {
      await this.release(s)
      throw e
    }
  }
  private async release(s: Session) {
    const h = this.handles.get(s.native)
    if (h) {
      await h.dispose()
      this.handles.delete(s.native)
      this.attached.delete(s.native)
    }
  }
  async action(client: string, id: string, op: string, signal?: AbortSignal) {
    const s = this.store.get(client, id)
    if (op === 'cancel') {
      const job = this.active.get(s.native)
      if (!job)
        throw new ApiError(409, 'not_running', 'No bridge turn is running.')
      job.abort(
        new ApiError(
          409,
          'canceled',
          'Turn canceled. Reset the session before continuing.',
        ),
      )
      return { id, status: 'canceling' }
    }
    return this.exclusive(client, id, async () => {
      signal?.throwIfAborted()
      const current = this.store.get(client, id)
      await this.release(current)
      if (op === 'delete') {
        this.store.replace(current)
        return { id, deleted: true }
      }
      if (op === 'reset')
        return this.describe(await this.create(client, id, {}, signal, current))
      return this.describe(current)
    })
  }
  async chat(
    client: string,
    id: string,
    q: Chat,
    key: string | undefined,
    base: Pick<Result, 'id' | 'created'>,
    signal: AbortSignal,
    emit: Emit,
    onModel: (id: string) => void,
  ) {
    if (q.temperature !== undefined)
      invalid(
        'temperature',
        'Managed runtime has no per-request temperature control.',
      )
    if (q.stop !== undefined)
      invalid('stop', 'Managed runtime has no per-request stop control.')
    const signature = digest(
      JSON.stringify({ ...q, session_id: id, stream: undefined }),
    )
    return this.exclusive(client, id, async () => {
      signal.throwIfAborted()
      let s = this.store.find(client, id)
      if (key && s) {
        const receipt = this.store.receipt(s.native, key, signature)
        if (receipt) return receipt
      }
      if (s?.dirty) conflict('Previous turn has uncertain or partial history.')
      if (s && q.agent_preset !== undefined && q.agent_preset !== s.preset)
        conflict('Preset is fixed for this session.')
      if (s && q.max_tokens !== undefined && q.max_tokens !== s.maxTokens)
        invalid(
          'max_tokens',
          'Managed max_tokens is fixed when a session is created.',
        )
      const extra = suffix(s ?? { messages: [], fingerprints: [] }, q.messages)
      const system = extra
        .filter((m) => m.role === 'system')
        .map((m) => m.content)
        .join('\n\n')
      const prefix = extra.slice(0, -1).filter((m) => m.role !== 'system')
      const initial = !s?.messages.length
      if (!s)
        s = await this.create(client, id, q, signal, undefined, system, prefix)
      const route = await this.route(q, s, signal)
      onModel(modelId(route.provider, route.model))
      let { agent } = await this.handle(s, false, route, signal)
      if (agent.session.seq < s.seq)
        conflict('Native history is shorter than the snapshot.')
      if (agent.session.seq !== s.seq) {
        const count = agent.session.seq - s.seq
        if (!(await this.ctx.sessions.flush(agent.session)))
          conflict('Native session storage did not confirm a durability checkpoint.')
        await using reader = await this.ctx.sessionPersistence.open(agent.session.id, 'read', { signal })
        const { events } = await reader.read(s.seq, count, { signal })
        if (events.length !== count || agent.session.seq !== s.seq + count ||
          events.some((event) => event.type !== 'session/end-seed'))
          conflict('Native history changed outside this bridge.')
      }
      if (agent.status !== 'idle') conflict('Native session is busy.')
      if (initial && prefix.length && !s.dirty) {
        // A session pre-created via REST is blank. The factory accepts replay only on create.
        await this.release(s)
        s = await this.create(client, id, q, signal, s, system, prefix)
        agent = (await this.handle(s, false, route, signal)).agent
      }
      const control = new AbortController()
      const combined = AbortSignal.any([signal, control.signal])
      combined.throwIfAborted()
      this.active.set(s.native, control)
      try {
        s.dirty = true
        this.store.save(s) // Crash fence before the first native mutation.
        if (system && !s.system) {
          s.system = system
          agent.ctx.effect(() =>
            agent.ctx.systemPrompt.section({
              name: 'openai-bridge.system',
              order: 1000,
              text: system,
              interpolate: false,
            }),
          )
        }
        agent.model.select(route)
        if (!initial)
          for (const m of prefix)
            agent.session.append('user/message', userMessage(m.content), {
              surfaceOp: 'append',
            })
        const output = await runTurn(
          this.ctx,
          agent,
          extra.at(-1)!.content,
          combined,
          emit,
        )
        await this.ctx.sessions.flush(agent.session)
        s.model = modelId(route.provider, route.model)
        s.effort = route.reasoningEffort
        s.messages = [
          ...q.messages,
          { role: 'assistant', content: output.text },
        ]
        s.fingerprints = s.messages.map(fingerprint)
        s.lastActiveAt = Date.now()
        s.seq = agent.session.seq
        s.dirty = false
        const result = { ...base, ...output, model: s.model }
        this.store.commit(s, key, signature, result)
        this.attached.set(s.native, s)
        return result
      } finally {
        this.active.delete(s.native)
      }
    })
  }
  async sweep() {
    for (const s of this.attached.values()) {
      if (
        !this.handles.has(s.native) ||
        this.active.has(s.native) ||
        Date.now() - s.lastActiveAt < this.options().idleMs
      )
        continue
      await this.exclusive(s.client, s.id, async () => {
        const now = this.store.find(s.client, s.id)
        if (now && Date.now() - now.lastActiveAt >= this.options().idleMs)
          await this.release(now)
      })
    }
  }
  async shutdown() {
    this.stopping = true
    for (const c of this.active.values())
      c.abort(new ApiError(503, 'stopping', 'Bridge is shutting down.'))
    await Promise.allSettled(this.locks.values())
    await Promise.all([...this.handles.values()].map((h) => h.dispose()))
    this.handles.clear()
    this.attached.clear()
  }
}
