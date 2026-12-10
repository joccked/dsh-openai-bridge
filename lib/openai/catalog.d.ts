import type { Context } from '@deepseek-ai/cordis';
export declare function modelId(provider: string, model: string): string;
export declare function catalog(ctx: Context): Promise<{
    id: string;
    object: string;
    created: number;
    owned_by: string;
    name: string;
    model: string;
}[]>;
export declare function select(ctx: Context, id: string, effort?: string, signal?: AbortSignal): Promise<{
    reasoningEffort?: import("@deepseek-ai/dsh-llm").ReasoningEffortId | undefined;
    provider: string;
    model: string;
}>;
