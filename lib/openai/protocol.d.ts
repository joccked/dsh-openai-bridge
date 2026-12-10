import { z } from 'zod';
import type { TokenUsage } from '@deepseek-ai/dsh-llm';
export declare class ApiError extends Error {
    readonly status: number;
    readonly code: string;
    readonly param: string | null;
    constructor(status: number, code: string, message: string, param?: string | null);
}
export declare function invalid(param: string, message: string): never;
export declare function conflict(message: string): never;
export declare function parse<T>(schema: z.ZodType<T>, value: unknown): T;
export declare const identifier: z.ZodString;
export declare const message: z.ZodObject<{
    role: z.ZodEnum<{
        user: "user";
        system: "system";
        assistant: "assistant";
    }>;
    content: z.ZodString;
}, z.core.$strict>;
export type Message = z.infer<typeof message>;
export declare const createBody: z.ZodObject<{
    session_id: z.ZodOptional<z.ZodString>;
    agent_preset: z.ZodOptional<z.ZodString>;
    model: z.ZodOptional<z.ZodString>;
    reasoning_effort: z.ZodOptional<z.ZodString>;
    max_tokens: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>;
export declare const chatBody: z.ZodObject<{
    session_id: z.ZodOptional<z.ZodString>;
    agent_preset: z.ZodOptional<z.ZodString>;
    model: z.ZodOptional<z.ZodString>;
    reasoning_effort: z.ZodOptional<z.ZodString>;
    max_tokens: z.ZodOptional<z.ZodNumber>;
    messages: z.ZodArray<z.ZodObject<{
        role: z.ZodEnum<{
            user: "user";
            system: "system";
            assistant: "assistant";
        }>;
        content: z.ZodString;
    }, z.core.$strict>>;
    stream: z.ZodDefault<z.ZodBoolean>;
    context_mode: z.ZodOptional<z.ZodEnum<{
        none: "none";
        managed: "managed";
    }>>;
    temperature: z.ZodOptional<z.ZodNumber>;
    stop: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodArray<z.ZodString>]>>;
}, z.core.$strict>;
export type Chat = z.infer<typeof chatBody>;
export declare const completion: z.ZodObject<{
    id: z.ZodString;
    created: z.ZodNumber;
    model: z.ZodString;
    text: z.ZodString;
    reason: z.ZodEnum<{
        length: "length";
        stop: "stop";
    }>;
    usage: z.ZodObject<{
        prompt_tokens: z.ZodNumber;
        completion_tokens: z.ZodNumber;
        total_tokens: z.ZodNumber;
    }, z.core.$strip>;
}, z.core.$strip>;
export type Result = z.infer<typeof completion>;
export declare function usage(u?: TokenUsage): {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
};
export declare function publicError(e: unknown): {
    status: number;
    body: {
        error: {
            message: string;
            type: string;
            code: string;
            param: string | null;
        };
    };
};
export type Emit = (text: string) => void;
