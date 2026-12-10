import { z } from 'zod'
const options = z.object({
  enabled: z.boolean(),
  host: z.string(),
  port: z.number(),
  defaultMode: z.enum(['none', 'managed']),
  defaultModel: z.string(),
  defaultEffort: z.string(),
  defaultPreset: z.string(),
  systemPrompt: z.string(),
  idleMs: z.number(),
  maxAgents: z.number(),
  timeoutMs: z.number(),
  bodyBytes: z.number(),
  requestsPerMinute: z.number(),
})
const session = z.object({
  id: z.string(),
  client_id: z.string(),
  model: z.string(),
  status: z.string(),
  agent_preset: z.string().nullable(),
  last_active_at: z.number(),
})
export const overview = z.object({
  options,
  revision: z.number(),
  clients: z.array(z.string()),
  sessions: z.array(session),
  address: z.object({ host: z.string(), port: z.number() }).nullable(),
  listenerError: z.boolean(),
  activeAgents: z.number(),
  stats: z.object({
    requests: z.number(),
    successes: z.number(),
    failures: z.number(),
    concurrent: z.number(),
  }),
})
export const inventory = z.object({
  models: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      owned_by: z.string(),
      efforts: z.array(z.object({ id: z.string(), name: z.string() })),
    }),
  ),
  presets: z.array(
    z.object({ id: z.string(), name: z.string(), broken: z.string() }),
  ),
})
export type Call = (payload: object) => Promise<unknown>
export type Settings = z.infer<typeof options>
export type Summary = z.infer<typeof overview>
export type SessionRow = z.infer<typeof session>
