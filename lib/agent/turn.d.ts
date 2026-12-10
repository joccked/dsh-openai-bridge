import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import { type Emit } from '../openai/protocol.js';
export declare function runTurn(ctx: Context, agent: Agent, input: string, signal: AbortSignal, emit: Emit): Promise<{
    text: string;
    usage: {
        prompt_tokens: number;
        completion_tokens: number;
        total_tokens: number;
    };
    reason: "length" | "stop";
}>;
