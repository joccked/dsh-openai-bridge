import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-llm'
import { invalid } from './protocol.js'
export function modelId(provider: string, model: string) {
  return encodeURIComponent(provider) + '/' + encodeURIComponent(model)
}
export async function catalog(ctx: Context) {
  const groups = await Promise.all(
    ctx.llm.listProviders().map((p) => ctx.llm.listModels(p.id)),
  )
  return groups.flat().map((m) => ({
    id: modelId(m.provider, m.id),
    object: 'model',
    created: 0,
    owned_by: m.provider,
    name: m.name,
    model: m.id,
  }))
}
export async function select(
  ctx: Context,
  id: string,
  effort?: string,
  signal?: AbortSignal,
) {
  const parts = id.split('/')
  const bad = () =>
    invalid('model', 'Select a registered model from GET /v1/models.')
  if (parts.length !== 2) bad()
  const decode = (value: string) => {
    try {
      return decodeURIComponent(value)
    } catch {
      return bad()
    }
  }
  const provider = decode(parts[0]!),
    model = decode(parts[1]!)
  if (
    modelId(provider, model) !== id ||
    !ctx.llm.listProviders().some((entry) => entry.id === provider) ||
    !(await ctx.llm.listModels(provider)).some((entry) => entry.id === model)
  )
    bad()
  const info = await ctx.llm.resolveModelInfo(provider, model, signal)
  const level = info.reasoning?.efforts.find((x) => x.id === effort)
  if (effort && !level)
    invalid(
      'reasoning_effort',
      'Unsupported effort for this model. Available: ' +
        (info.reasoning?.efforts.map((x) => x.id).join(', ') || 'none'),
    )
  return { provider, model, ...(level ? { reasoningEffort: level.id } : {}) }
}
