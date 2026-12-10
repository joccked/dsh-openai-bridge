import { ApiError, conflict, usage, } from '../openai/protocol.js';
import { userMessage } from '../openai/one-shot.js';
import { TextDeltas } from '../openai/text.js';
// The claimed message ID identifies this request across queueing and multiple steps.
export async function runTurn(ctx, agent, input, signal, emit) {
    const message = userMessage(input);
    let turn, attempt, live = '', committed = '', stepText = '', sent = false, diverged = false;
    let reason;
    let deltas = new TextDeltas(), outputError;
    let turnStarts = 0;
    let nativeFailure = false;
    const tokens = usage();
    function event(e) {
        if (e.type === 'turn/start')
            turnStarts++;
        if (e.type === 'user/message' && e.data.id === message.id)
            sent = true;
        if (e.type === 'assistant/message' && e.data.turn === turn) {
            committed += e.data.message.content
                .flatMap((b) => (b.type === 'text' ? [b.text] : []))
                .join('');
            const u = usage(e.data.usage);
            tokens.prompt_tokens += u.prompt_tokens;
            tokens.completion_tokens += u.completion_tokens;
            tokens.total_tokens += u.total_tokens;
        }
        if (e.type === 'turn/end' && e.data.turn === turn) {
            if (e.data.reason.kind === 'completed')
                reason = 'stop';
            else if (e.data.reason.kind === 'max-tokens')
                reason = 'length';
            else
                nativeFailure = true;
        }
    }
    const off = [
        ctx.on('agent/inbox/claimed', (e) => {
            if (e.agent.id === agent.id && e.message.id === message.id)
                turn = e.turn;
        }),
        ctx.on('session/event', (s, e) => {
            if (s.id === agent.id)
                event(e);
        }),
        ctx.on('agent/assistant-stream', ({ agent: a, frame: f }) => {
            if (a.id !== agent.id)
                return;
            if (f.type === 'start') {
                attempt = f.turn === turn ? f.attemptId : undefined;
                stepText = '';
                deltas = new TextDeltas();
                return;
            }
            if (f.attemptId !== attempt)
                return;
            if (f.type === 'end') {
                if (stepText &&
                    (f.outcome.kind !== 'committed' ||
                        f.outcome.eventType !== 'assistant/message'))
                    diverged = true;
                attempt = undefined;
                return;
            }
            try {
                const delta = deltas.read(f.chunk);
                if (delta) {
                    stepText += delta;
                    live += delta;
                    emit(delta);
                }
            }
            catch (e) {
                outputError = e;
                agent.cancel({ kind: 'user' });
            }
        }),
    ];
    const cancel = () => agent.cancel({ kind: 'user' });
    signal.addEventListener('abort', cancel, { once: true });
    try {
        signal.throwIfAborted();
        agent.followup(message);
        await agent.whenIdle();
        signal.throwIfAborted();
        if (outputError)
            throw outputError;
        if (turnStarts !== 1)
            conflict('Unexpected concurrent native turn.');
        if (!sent || !reason || nativeFailure)
            throw new ApiError(409, 'turn_incomplete', 'Agent turn did not complete. Reset the session before continuing.');
        if (diverged || live !== committed)
            conflict('Live output differs from the committed turn.');
        return { text: committed, usage: tokens, reason };
    }
    finally {
        signal.removeEventListener('abort', cancel);
        for (const dispose of off)
            dispose();
    }
}
