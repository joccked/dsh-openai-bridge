import s from '@deepseek-ai/schemastery'
const positive = (value: number) =>
  s.number().role('integer').min(1).default(value).volatile()
export const Config = s.object({
  dataDir: s
    .string()
    .description('Optional absolute directory for this profile'),
  enabled: s.boolean().default(true).volatile(),
  host: s.string().default('127.0.0.1').volatile(),
  port: s.number().role('integer').min(1).max(65535).default(8787).volatile(),
  defaultMode: s.union(['none', 'managed']).default('none').volatile(),
  defaultModel: s.string().default('').volatile(),
  defaultEffort: s.string().default('').volatile(),
  defaultPreset: s.string().default('').volatile(),
  systemPrompt: s.string().default('').volatile(),
  idleMs: positive(600000),
  maxAgents: positive(16),
  timeoutMs: positive(120000),
  bodyBytes: positive(1048576),
  requestsPerMinute: positive(120),
})
export type BridgeConfig = ReturnType<typeof Config>
export function settings(c: BridgeConfig) {
  return {
    enabled: c.enabled.get(),
    host: c.host.get(),
    port: c.port.get(),
    defaultMode: c.defaultMode.get(),
    defaultModel: c.defaultModel.get(),
    defaultEffort: c.defaultEffort.get(),
    defaultPreset: c.defaultPreset.get(),
    systemPrompt: c.systemPrompt.get(),
    idleMs: c.idleMs.get(),
    maxAgents: c.maxAgents.get(),
    timeoutMs: c.timeoutMs.get(),
    bodyBytes: c.bodyBytes.get(),
    requestsPerMinute: c.requestsPerMinute.get(),
  }
}
export type Options = ReturnType<typeof settings>
