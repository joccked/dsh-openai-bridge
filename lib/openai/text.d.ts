import type { StreamChunk } from '@deepseek-ai/dsh-llm';
/** Some adapters publish their complete text only at block-end. */
export declare class TextDeltas {
    private blocks;
    read(chunk: StreamChunk): string;
}
