import { type SessionEvent } from '@deepseek-ai/dsh-session';
import { type Message } from '../openai/protocol.js';
import { type Session } from '../storage.js';
export declare function fingerprint(m: Message): string;
export declare function suffix(s: Pick<Session, 'messages' | 'fingerprints'>, messages: Message[]): {
    role: "user" | "system" | "assistant";
    content: string;
}[];
export declare function historySeed(prefix: Message[]): SessionEvent[];
