import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/src/client/contract/slots.ts'
import type { ConnectionHandle } from '@deepseek-ai/dsh-client-connection/client'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import {
  Button,
  Input,
  SegmentedControl,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { z } from 'zod'
import {
  inventory,
  overview,
  type Call,
  type SessionRow,
  type Settings,
  type Summary,
} from './contracts.js'
const tabs = [
  { value: 'service', label: '服务配置' },
  { value: 'models', label: '模型配置' },
  { value: 'sessions', label: '会话管理' },
  { value: 'status', label: '运行状态' },
] as const
const card: CSSProperties = {
  padding: '4px 16px',
  border: '1px solid var(--dsw-alias-settings-card-stroke)',
  borderRadius: 'var(--dsw-radius-xl)',
  background: 'var(--dsw-alias-settings-card-fill)',
}
const row: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 16,
  padding: '10px 0',
  flexWrap: 'wrap',
}
const selectStyle: CSSProperties = {
  font: 'inherit',
  color: 'inherit',
  background: 'var(--dsw-alias-settings-card-fill)',
  maxWidth: '100%',
  padding: 5,
  border: '1px solid var(--dsw-alias-settings-card-stroke)',
  borderRadius: 6,
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={row}>
      <span>{label}</span>
      {children}
    </label>
  )
}
function Form({
  initial,
  revision,
  call,
  saved,
  mode,
  models,
}: {
  initial: Settings
  revision: number
  call: Call
  saved: () => Promise<void>
  mode: string
  models: z.infer<typeof inventory>
}) {
  const [v, set] = useState(initial),
    [message, note] = useState(''),
    [busy, wait] = useState(false)
  const edit = <K extends keyof Settings>(k: K, value: Settings[K]) => {
    set((old) => ({ ...old, [k]: value }))
    note('')
  }
  const model = models.models.find((m) => m.id === v.defaultModel)
  async function save() {
    wait(true)
    try {
      await call({ action: 'save', options: v, revision })
      await saved()
      note('已保存')
    } catch (e) {
      note(String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <div style={card}>
        {mode === 'service' ? (
          <>
            <Field label="启用 API 服务">
              <input
                type="checkbox"
                checked={v.enabled}
                onChange={(e) => edit('enabled', e.target.checked)}
              />
            </Field>
            <Field label="默认模型">
              <span>{v.defaultModel || '由请求指定'}</span>
            </Field>
            <Field label="监听地址">
              <Input
                value={v.host}
                onChange={(e) => edit('host', e.target.value)}
              />
            </Field>
            <Field label="默认调用模式">
              <select
                style={selectStyle}
                value={v.defaultMode}
                onChange={(e) =>
                  edit(
                    'defaultMode',
                    e.target.value === 'managed' ? 'managed' : 'none',
                  )
                }
              >
                <option value="none">One-shot</option>
                <option value="managed">Managed</option>
              </select>
            </Field>
            <Field label="默认 Agent Preset">
              <select
                style={selectStyle}
                value={v.defaultPreset}
                onChange={(e) => edit('defaultPreset', e.target.value)}
              >
                <option value="">使用 DSH 默认值</option>
                {models.presets.map((p) => (
                  <option key={p.id} value={p.id} disabled={!!p.broken}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            {(
              [
                ['port', '监听端口'],
                ['idleMs', '闲置回收（毫秒）'],
                ['maxAgents', '最大活动 Agent 数'],
                ['timeoutMs', '请求超时（毫秒）'],
                ['bodyBytes', '请求体上限（字节）'],
                ['requestsPerMinute', '每客户端每分钟请求数'],
              ] as const
            ).map(([k, label]) => (
              <Field key={k} label={label}>
                <Input
                  type="number"
                  min={1}
                  value={v[k]}
                  onChange={(e) => edit(k, Number(e.target.value))}
                />
              </Field>
            ))}
            <Field label="One-shot 默认系统提示">
              <Input
                value={v.systemPrompt}
                onChange={(e) => edit('systemPrompt', e.target.value)}
              />
            </Field>
          </>
        ) : (
          <>
            <Field label="默认 Provider / Model">
              <select
                style={selectStyle}
                value={v.defaultModel}
                onChange={(e) =>
                  set({ ...v, defaultModel: e.target.value, defaultEffort: '' })
                }
              >
                <option value="">由请求指定</option>
                {models.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.owned_by} / {m.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="默认推理强度">
              <select
                style={selectStyle}
                disabled={!model?.efforts.length}
                value={v.defaultEffort}
                onChange={(e) => edit('defaultEffort', e.target.value)}
              >
                <option value="">适配器默认</option>
                {model?.efforts.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </Field>
            {model && !model.efforts.length && (
              <p>该模型的适配器未公布可选推理等级。</p>
            )}
            {!models.models.length && (
              <p>DSH 尚未公布模型。请先在宿主的模型设置中配置 Provider。</p>
            )}
            {models.models.map((m) => (
              <div style={row} key={m.id}>
                <span>{m.id}</span>
                <span>
                  {m.efforts.map((e) => e.name).join(' · ') || '无可选推理等级'}
                </span>
              </div>
            ))}
          </>
        )}
      </div>
      <div style={row}>
        <Button variant="primary" disabled={busy} onClick={() => void save()}>
          保存配置
        </Button>
        <span role="status">{message}</span>
      </div>
    </>
  )
}
function Keys({
  clients,
  call,
  reload,
}: {
  clients: string[]
  call: Call
  reload: () => Promise<void>
}) {
  const [client, set] = useState(''),
    [prompt, ask] = useState(false),
    [key, show] = useState(''),
    [error, note] = useState('')
  async function rotate() {
    ask(false)
    show('')
    try {
      const r = z
        .object({ key: z.string() })
        .parse(await call({ action: 'rotate', client }))
      show(r.key)
      await reload()
    } catch (e) {
      note(String(e))
    }
  }
  return (
    <section>
      <h3>客户端 API Key</h3>
      <div style={card}>
        {clients.map((c) => (
          <div key={c} style={row}>
            <span>{c}</span>
            <code>••••••••</code>
          </div>
        ))}
        <Field label="客户端标识">
          <Input
            value={client}
            onChange={(e) => {
              set(e.target.value)
              ask(false)
              show('')
            }}
          />
        </Field>
        {prompt ? (
          <div style={row}>
            为 {client} 生成密钥？现有密钥会立即失效。
            <Button onClick={() => void rotate()}>确认生成</Button>
            <Button onClick={() => ask(false)}>返回</Button>
          </div>
        ) : (
          <Button
            disabled={!client}
            onClick={() => {
              show('')
              ask(true)
            }}
          >
            生成或轮换密钥
          </Button>
        )}
        {key && (
          <div>
            <p>请复制本次生成的密钥，关闭后无法再次查看。</p>
            <code style={{ overflowWrap: 'anywhere', userSelect: 'all' }}>
              {key}
            </code>
            <Button onClick={() => show('')}>关闭</Button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  )
}
function Sessions({
  rows,
  call,
  reload,
}: {
  rows: SessionRow[]
  call: Call
  reload: () => Promise<void>
}) {
  const [details, show] = useState(''),
    [pending, ask] = useState<{ s: SessionRow; op: string; label: string }>(),
    [error, note] = useState('')
  async function run(s: SessionRow, op: string) {
    try {
      const r = await call({
        action: 'session',
        op,
        client: s.client_id,
        id: s.id,
      })
      show(op === 'details' ? JSON.stringify(r, null, 2) : '')
      await reload()
    } catch (e) {
      note(String(e))
    } finally {
      ask(undefined)
    }
  }
  return (
    <>
      <div style={card}>
        {!rows.length && <p>尚无桥接会话。</p>}
        {rows.map((s) => (
          <article
            key={JSON.stringify([s.client_id, s.id])}
            style={{ padding: '12px 0' }}
          >
            <strong>{s.id}</strong>
            <div style={row}>
              {s.client_id} · {s.agent_preset ?? '宿主组合'} · {s.model} ·{' '}
              {s.status}
              <time>{new Date(s.last_active_at).toLocaleString()}</time>
            </div>
            <Button onClick={() => void run(s, 'details')}>详情与历史</Button>
            {[
              ['cancel', '取消任务'],
              ['close', '关闭 Agent'],
              ['reset', '重置'],
              ['delete', '删除'],
            ].map(([op, label]) => (
              <Button
                key={op}
                disabled={op === 'cancel' && s.status !== 'running'}
                onClick={() => ask({ s, op: op!, label: label! })}
              >
                {label}
              </Button>
            ))}
          </article>
        ))}
      </div>
      {pending && (
        <div role="alert" style={card}>
          <p>
            确认对 {pending.s.client_id} / {pending.s.id} 执行“{pending.label}
            ”？重置或删除会解除原生会话映射，DSH 保留原始日志。
          </p>
          <Button onClick={() => void run(pending.s, pending.op)}>确认</Button>
          <Button onClick={() => ask(undefined)}>返回</Button>
        </div>
      )}
      {details && (
        <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {details}
        </pre>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  )
}
function Panel({ call }: { call: Call }) {
  const [tab, pick] = useState<(typeof tabs)[number]['value']>('service'),
    [info, set] = useState<Summary>(),
    [error, note] = useState(''),
    [models, list] = useState<z.infer<typeof inventory>>({
      models: [],
      presets: [],
    })
  const reload = async () => {
    set(overview.parse(await call({ action: 'overview' })))
  }
  useEffect(() => {
    let live = true
    const load = async () => {
      try {
        const v = overview.parse(await call({ action: 'overview' }))
        if (live) set(v)
      } catch (e) {
        if (live) note(String(e))
      }
    }
    void load()
    void call({ action: 'catalog' })
      .then((v) => {
        if (live) list(inventory.parse(v))
      })
      .catch((e) => {
        if (live) note(String(e))
      })
    const timer =
      tab === 'status' || tab === 'sessions'
        ? setInterval(() => void load(), 3000)
        : undefined
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [tab, call])
  return (
    <section
      style={{
        display: 'grid',
        gap: 16,
        minWidth: 0,
        color: 'var(--dsw-alias-label-primary)',
      }}
    >
      <h2 style={{ fontSize: 18, fontWeight: 500, margin: '8px 0' }}>
        OpenAI Bridge
      </h2>
      <SegmentedControl
        id="bridge-tabs"
        value={tab}
        options={tabs}
        onChange={pick}
        label="OpenAI Bridge 设置"
      />
      {error && <p role="alert">{error}</p>}
      {!info ? (
        <p>正在读取宿主配置…</p>
      ) : (
        <>
          {(tab === 'service' || tab === 'models') && (
            <Form
              key={tab + info.revision}
              initial={info.options}
              revision={info.revision}
              mode={tab}
              models={models}
              call={call}
              saved={reload}
            />
          )}
          {tab === 'service' && (
            <Keys clients={info.clients} call={call} reload={reload} />
          )}
          {tab === 'sessions' && (
            <Sessions rows={info.sessions} call={call} reload={reload} />
          )}
          {tab === 'status' && (
            <div style={card}>
              {Object.entries({
                'HTTP 服务': info.address
                  ? '监听中'
                  : info.listenerError
                    ? '监听失败'
                    : '已停止',
                监听地址: info.address
                  ? info.address.host + ':' + info.address.port
                  : '—',
                '活动 Agent': info.activeAgents,
                累计请求: info.stats.requests,
                成功: info.stats.successes,
                失败: info.stats.failures,
                当前并发: info.stats.concurrent,
              }).map(([k, v]) => (
                <div style={row} key={k}>
                  <span>{k}</span>
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
export const inject = ['slots', 'connection']
export function apply(ctx: Context & { connection: ConnectionHandle }) {
  const call: Call = async (payload) => {
    const r = await ctx.connection.rpc.call(
      '/api',
      'dsh-openai-bridge',
      payload,
      AbortSignal.timeout(15000),
    )
    if (!r.ok) throw new Error(r.error.message)
    return r.value
  }
  ctx.slots.inject('settings.section', () =>
    ctx.slots.register(
      {
        name: 'settings.section',
        id: 'openai-bridge',
        order: 30,
        label: 'OpenAI Bridge',
      },
      () => <Panel call={call} />,
    ),
  )
}
