import type { Context } from '@deepseek-ai/cordis';
import type { Options } from '../config.js';
import { Store, type Session, type Summary } from '../storage.js';
import { type Chat, type Message, type Emit, type Result } from '../openai/protocol.js';
type SelectionInput = Pick<Chat, 'model' | 'agent_preset' | 'reasoning_effort' | 'max_tokens'>;
export declare class Manager {
    private ctx;
    readonly store: Store;
    private options;
    private workspaceRoot;
    private handles;
    private locks;
    private attached;
    private pending;
    private active;
    private stopping;
    constructor(ctx: Context, store: Store, options: () => Options, workspaceRoot: string);
    get count(): number;
    exclusive<T>(client: string, id: string, task: () => Promise<T>): Promise<T>;
    describe(s: Summary): {
        id: string;
        client_id: string;
        model: string;
        agent_preset: string | null;
        reasoning_effort: string | null;
        created_at: number;
        last_active_at: number;
        status: string;
    };
    private handle;
    private route;
    create(client: string, id: string, q: SelectionInput, signal?: AbortSignal, old?: Session, system?: string, prefix?: Message[]): Promise<{
        client: string;
        id: string;
        native: string;
        model: string;
        createdAt: number;
        lastActiveAt: number;
        dirty: boolean;
        seq: number;
        messages: {
            role: "user" | "system" | "assistant";
            content: string;
        }[];
        fingerprints: string[];
        system: string;
        preset?: string | undefined;
        effort?: string | undefined;
        maxTokens?: number | undefined;
    }>;
    private release;
    action(client: string, id: string, op: string, signal?: AbortSignal): Promise<{
        id: string;
        client_id: string;
        model: string;
        agent_preset: string | null;
        reasoning_effort: string | null;
        created_at: number;
        last_active_at: number;
        status: string;
    } | {
        id: string;
        deleted: boolean;
    } | {
        id: string;
        status: string;
    }>;
    chat(client: string, id: string, q: Chat, key: string | undefined, base: Pick<Result, 'id' | 'created'>, signal: AbortSignal, emit: Emit, onModel: (id: string) => void): Promise<{
        id: string;
        created: number;
        model: string;
        text: string;
        reason: "length" | "stop";
        usage: {
            prompt_tokens: number;
            completion_tokens: number;
            total_tokens: number;
        };
    }>;
    sweep(): Promise<void>;
    shutdown(): Promise<void>;
}
export {};
