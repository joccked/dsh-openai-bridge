import type { Context } from '@deepseek-ai/cordis';
import type { ModelSelection } from '@deepseek-ai/dsh-agent';
import { type Chat, type Emit } from './protocol.js';
export declare const userMessage: (text: string) => {
    source: {
        kind: "user";
    };
    content: {
        type: "text";
        text: string;
    }[];
} & Pick<import("@deepseek-ai/dsh-llm").UserMessage, "id" | "role">;
export declare const assistantMessage: (text: string, route: ModelSelection) => import("@deepseek-ai/dsh-llm").AssistantMessage;
export declare function oneShot(ctx: Context, q: Chat, route: ModelSelection, fallback: string, signal: AbortSignal, emit: Emit): Promise<{
    text: string;
    usage: {
        prompt_tokens: number;
        completion_tokens: number;
        total_tokens: number;
    };
    reason: "length" | "stop";
}>;
