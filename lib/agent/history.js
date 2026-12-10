import { SessionSeq } from '@deepseek-ai/dsh-session';
import { createSystemMessage } from '@deepseek-ai/dsh-llm';
import { assistantMessage, userMessage } from '../openai/one-shot.js';
import { conflict } from '../openai/protocol.js';
import { digest } from '../storage.js';
export function fingerprint(m) {
    return digest(JSON.stringify([m.role, m.content]));
}
export function suffix(s, messages) {
    if (s.fingerprints.length >= messages.length ||
        s.fingerprints.some((f, i) => !messages[i] || fingerprint(messages[i]) !== f))
        conflict('Full message history must match the committed prefix and include a new user message.');
    const extra = messages.slice(s.fingerprints.length);
    if (extra.at(-1)?.role !== 'user')
        conflict('The final message must be a user message.');
    if (s.messages.length && extra.some((m) => m.role !== 'user'))
        conflict('Only new user messages can extend a running conversation.');
    if (!s.messages.length &&
        extra
            .slice(extra.findIndex((m) => m.role !== 'system'))
            .some((m) => m.role === 'system'))
        conflict('Managed system messages belong at the start of the initial history.');
    return extra;
}
// Seed replay happens before agent publication. Imported answers have no upstream usage or route.
export function historySeed(prefix) {
    const events = [];
    const stamp = () => ({ seq: SessionSeq(events.length), time: Date.now() });
    let turn = 1, opened = false;
    for (const m of prefix) {
        if (m.role === 'system')
            continue;
        const position = { turn, step: 1 };
        if (!opened) {
            events.push({ ...stamp(), type: 'turn/start', data: { turn } });
            events.push({ ...stamp(), type: 'step/start', data: position });
            opened = true;
        }
        if (events.length === 2)
            events.push({
                ...stamp(),
                type: 'system/message',
                data: { turn, step: 1, message: createSystemMessage('') },
                surfaceOp: 'append',
            });
        if (m.role === 'user') {
            events.push({
                ...stamp(),
                type: 'user/message',
                data: userMessage(m.content),
                surfaceOp: 'append',
            });
            continue;
        }
        const block = { type: 'text', text: m.content };
        const chunks = [
            { type: 'block-start', index: 0, blockType: 'text' },
            { type: 'text-delta', index: 0, text: m.content },
            { type: 'block-end', index: 0, block },
            { type: 'finish', reason: { kind: 'stop' } },
        ];
        const stream = chunks.map((chunk) => ({
            type: 'chunk',
            time: Date.now(),
            chunk,
        }));
        const message = assistantMessage(m.content, {
            provider: 'external',
            model: 'unspecified',
        });
        events.push({
            ...stamp(),
            type: 'assistant/message',
            surfaceOp: 'append',
            data: { ...position, message, stream },
        });
        events.push({ ...stamp(), type: 'step/end', data: position });
        events.push({
            ...stamp(),
            type: 'turn/end',
            data: { turn, reason: { kind: 'completed' } },
        });
        opened = false;
        turn++;
    }
    if (opened) {
        events.push({ ...stamp(), type: 'step/end', data: { turn, step: 1 } });
        events.push({
            ...stamp(),
            type: 'turn/end',
            data: { turn, reason: { kind: 'completed' } },
        });
    }
    return events;
}
