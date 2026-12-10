import type { Context } from '@deepseek-ai/cordis'
import {
  createAssistantMessage,
  createSystemMessage,
  createUserMessage,
} from '@deepseek-ai/dsh-llm'
import type { ModelSelection } from '@deepseek-ai/dsh-agent'
import {
  ApiError,
  invalid,
  usage,
  type Chat,
  type Emit,
  type Result,
} from './protocol.js'
import { TextDeltas } from './text.js'
export const userMessage = (text: string) =>
  createUserMessage({
    source: { kind: 'user' },
    content: [{ type: 'text', text }],
  })
export const assistantMessage = (text: string, route: ModelSelection) =>
  createAssistantMessage({
    source: { provider: route.provider, model: route.model },
    content: [{ type: 'text', text }],
  })
export async function oneShot(
  ctx: Context,
  q: Chat,
  route: ModelSelection,
  fallback: string,
  signal: AbortSignal,
  emit: Emit,
) {
  if (q.agent_preset !== undefined)
    invalid('agent_preset', 'Presets require managed mode.')
  if (q.session_id !== undefined)
    invalid('session_id', 'Sessions require managed mode.')
  const messages = q.messages.map((m) =>
    m.role === 'user'
      ? userMessage(m.content)
      : m.role === 'assistant'
        ? assistantMessage(m.content, route)
        : createSystemMessage(m.content),
  )
  const options = {
    ...route,
    messages,
    signal,
    system:
      !messages.some((m) => m.role === 'system') && fallback
        ? fallback
        : undefined,
    temperature: q.temperature,
    maxTokens: q.max_tokens,
    stop: typeof q.stop === 'string' ? [q.stop] : q.stop,
  }
  let text = '',
    tokens = usage(),
    reason: Result['reason'] | undefined
  const deltas = new TextDeltas()
  for await (const chunk of ctx.llm.stream(options)) {
    signal.throwIfAborted()
    const delta = deltas.read(chunk)
    if (delta) {
      text += delta
      emit(delta)
    }
    if (chunk.type === 'usage') tokens = usage(chunk.usage)
    if (chunk.type === 'finish') {
      if (chunk.reason.kind === 'max-tokens') reason = 'length'
      else if (chunk.reason.kind === 'stop') reason = 'stop'
      else
        throw new ApiError(
          502,
          'model_error',
          'Provider did not complete the text request.',
        )
    }
  }
  if (!reason)
    throw new ApiError(
      502,
      'incomplete_stream',
      'Provider stream ended without a finish reason.',
    )
  return { text, usage: tokens, reason }
}
