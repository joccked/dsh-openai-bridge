import { z } from 'zod';
import { type Result } from './openai/protocol.js';
export declare const digest: (value: string) => string;
declare const record: z.ZodObject<{
    client: z.ZodString;
    id: z.ZodString;
    native: z.ZodString;
    preset: z.ZodOptional<z.ZodString>;
    model: z.ZodString;
    effort: z.ZodOptional<z.ZodString>;
    maxTokens: z.ZodOptional<z.ZodNumber>;
    createdAt: z.ZodNumber;
    lastActiveAt: z.ZodNumber;
    dirty: z.ZodBoolean;
    seq: z.ZodNumber;
    messages: z.ZodArray<z.ZodObject<{
        role: z.ZodEnum<{
            user: "user";
            system: "system";
            assistant: "assistant";
        }>;
        content: z.ZodString;
    }, z.core.$strict>>;
    fingerprints: z.ZodArray<z.ZodString>;
    system: z.ZodString;
}, z.core.$strip>;
declare const summary: z.ZodObject<{
    native: z.ZodString;
    id: z.ZodString;
    client: z.ZodString;
    model: z.ZodString;
    seq: z.ZodNumber;
    preset: z.ZodOptional<z.ZodString>;
    effort: z.ZodOptional<z.ZodString>;
    maxTokens: z.ZodOptional<z.ZodNumber>;
    createdAt: z.ZodNumber;
    lastActiveAt: z.ZodNumber;
    dirty: z.ZodBoolean;
}, z.core.$strip>;
export type Summary = z.infer<typeof summary>;
export type Session = z.infer<typeof record>;
export declare class Store {
    private readonly db;
    private readonly owner;
    constructor(dir: string);
    rotate(client: string): string;
    clients(): string[];
    authenticate(header: string | undefined): string;
    find(client: string, id: string): {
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
    } | undefined;
    get(client: string, id: string): {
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
    };
    list(client?: string): {
        native: string;
        id: string;
        client: string;
        model: string;
        seq: number;
        createdAt: number;
        lastActiveAt: number;
        dirty: boolean;
        preset?: string | undefined;
        effort?: string | undefined;
        maxTokens?: number | undefined;
    }[];
    save(s: Session): void;
    receipt(native: string, key: string, signature: string): {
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
    } | undefined;
    commit(s: Session, key: string | undefined, signature: string, result: Result): void;
    replace(old: Session, next?: Session): void;
    private transaction;
    close(): void;
}
export {};
