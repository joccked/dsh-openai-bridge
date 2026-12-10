import { z } from 'zod'
import type { TokenUsage } from '@deepseek-ai/dsh-llm'
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly param: string | null = null,
  ) {
    super(message)
  }
}
export function invalid(param: string, message: string): never {
  throw new ApiError(400, 'invalid_parameter', message, param)
}
export function conflict(message: string): never {
  throw new ApiError(
    409,
    'session_conflict',
    message + ' Reset or create a session.',
  )
}
export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value)
  if (!r.success) {
    const e = r.error.issues[0]!
    invalid(
      e.path.join('.') ||
        (e.code === 'unrecognized_keys' ? e.keys.join(',') : 'body'),
      e.message,
    )
  }
  return r.data
}
export const identifier = z.string().regex(/^[A-Za-z0-9_.~-]{1,128}$/)
export const message = z.strictObject({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string(),
})
export type Message = z.infer<typeof message>
export const createBody = z.strictObject({
  session_id: identifier.optional(),
  agent_preset: z.string().min(1).optional(),
  model: z.string().min(1).optional(),
  reasoning_effort: z.string().min(1).optional(),
  max_tokens: z.number().int().positive().optional(),
})
export const chatBody = createBody.extend({
  messages: z.array(message).min(1),
  stream: z.boolean().default(false),
  context_mode: z.enum(['none', 'managed']).optional(),
  temperature: z.number().min(0).max(2).optional(),
  stop: z
    .union([z.string().min(1), z.array(z.string().min(1)).min(1).max(4)])
    .optional(),
})
export type Chat = z.infer<typeof chatBody>
export const completion = z.object({
  id: z.string(),
  created: z.number(),
  model: z.string(),
  text: z.string(),
  reason: z.enum(['length', 'stop']),
  usage: z.object({
    prompt_tokens: z.number(),
    completion_tokens: z.number(),
    total_tokens: z.number(),
  }),
})
export type Result = z.infer<typeof completion>
export function usage(u?: TokenUsage) {
  const prompt_tokens =
    (u?.inputTokens ?? 0) +
    (u?.cacheReadTokens ?? 0) +
    (u?.cacheWriteTokens ?? 0)
  const completion_tokens = u?.outputTokens ?? 0
  return {
    prompt_tokens,
    completion_tokens,
    total_tokens: u?.totalTokens ?? prompt_tokens + completion_tokens,
  }
}
export function publicError(e: unknown) {
  const x =
    e instanceof ApiError
      ? e
      : new ApiError(500, 'internal_error', 'Bridge operation failed.')
  const type =
    x.status === 401
      ? 'authentication_error'
      : x.status === 429
        ? 'rate_limit_error'
        : x.status >= 500
          ? 'server_error'
          : 'invalid_request_error'
  return {
    status: x.status,
    body: { error: { message: x.message, type, code: x.code, param: x.param } },
  }
}
export type Emit = (text: string) => void
