import type { StreamChunk } from '@deepseek-ai/dsh-llm'
import { ApiError } from './protocol.js'

/** Some adapters publish their complete text only at block-end. */
export class TextDeltas {
  private blocks = new Map<number, string>()
  read(chunk: StreamChunk) {
    if (chunk.type === 'text-delta') {
      this.blocks.set(
        chunk.index,
        (this.blocks.get(chunk.index) ?? '') + chunk.text,
      )
      return chunk.text
    }
    if (chunk.type === 'block-end' && chunk.block.type === 'text') {
      const prefix = this.blocks.get(chunk.index) ?? ''
      if (!chunk.block.text.startsWith(prefix))
        throw new ApiError(
          502,
          'inconsistent_stream',
          'Provider revised previously streamed text.',
        )
      this.blocks.delete(chunk.index)
      return chunk.block.text.slice(prefix.length)
    }
    return ''
  }
}
