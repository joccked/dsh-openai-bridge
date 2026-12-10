import { createServer, } from 'node:http';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Manager } from './agent/manager.js';
import { catalog, select } from './openai/catalog.js';
import { oneShot } from './openai/one-shot.js';
import { ApiError, chatBody, createBody, identifier, invalid, parse, publicError, } from './openai/protocol.js';
import { digest } from './storage.js';
function json(res, status, value) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(value));
}
async function body(req, limit, empty = false) {
    if (Number(req.headers['content-length']) > limit)
        throw new ApiError(413, 'body_too_large', 'Request body exceeds the limit.');
    let size = 0;
    const chunks = [];
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += b.length;
        if (size > limit)
            throw new ApiError(413, 'body_too_large', 'Request body exceeds the limit.');
        chunks.push(b);
    }
    if (!size && empty)
        return {};
    if (req.headers['content-type']?.split(';')[0]?.trim() !== 'application/json')
        throw new ApiError(415, 'invalid_media_type', 'Send application/json.');
    try {
        const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        return data;
    }
    catch {
        invalid('body', 'Invalid JSON body.');
    }
}
function header(req, name) {
    const v = req.headers[name];
    if (Array.isArray(v))
        invalid(name, 'Header must occur once.');
    return v;
}
class WindowLimit {
    entries = new Map();
    check(key, limit) {
        const now = Date.now();
        let e = this.entries.get(key);
        if (!e || e.end <= now) {
            for (const [k, w] of this.entries)
                if (w.end <= now)
                    this.entries.delete(k);
            e = { end: now + 60000, count: 0 };
            this.entries.set(key, e);
        }
        if (++e.count > limit)
            throw new ApiError(429, 'rate_limit_exceeded', 'Request rate exceeded.');
    }
}
export class BridgeServer {
    ctx;
    manager;
    options;
    listener;
    controllers = new Set();
    limit = new WindowLimit();
    tasks = new Set();
    stats = { requests: 0, successes: 0, failures: 0, concurrent: 0 };
    constructor(ctx, manager, options) {
        this.ctx = ctx;
        this.manager = manager;
        this.options = options;
    }
    address() {
        const a = this.listener?.address();
        return typeof a === 'object' && a ? { host: a.address, port: a.port } : null;
    }
    async listen(host, port) {
        const srv = createServer({ maxHeaderSize: 16384 }, (req, res) => {
            void this.serve(req, res);
        });
        srv.requestTimeout = this.options().timeoutMs;
        await new Promise((resolve, reject) => {
            srv.once('error', reject);
            srv.listen(port, host, () => {
                srv.off('error', reject);
                resolve();
            });
        });
        this.listener = srv;
    }
    async close() {
        const srv = this.listener;
        this.listener = undefined;
        for (const c of this.controllers)
            c.abort(new ApiError(503, 'stopping', 'Listener stopped.'));
        if (srv) {
            const closed = new Promise((resolve) => srv.close(() => resolve()));
            srv.closeAllConnections();
            await closed;
        }
        await Promise.allSettled(this.tasks);
    }
    async serve(req, res) {
        const id = randomUUID(), c = new AbortController(), config = this.options();
        this.controllers.add(c);
        res.setHeader('X-Request-Id', id);
        res.setHeader('Cache-Control', 'no-store');
        this.stats.requests++;
        this.stats.concurrent++;
        const abort = () => {
            if (!res.writableEnded)
                c.abort(new ApiError(499, 'client_disconnected', 'Client disconnected.'));
        };
        res.once('close', abort);
        const timer = setTimeout(() => c.abort(new ApiError(504, 'request_timeout', 'Request deadline exceeded.')), config.timeoutMs);
        const expired = new Promise((_, reject) => c.signal.addEventListener('abort', () => reject(c.signal.reason), {
            once: true,
        }));
        const task = this.route(req, res, c.signal, config);
        this.tasks.add(task);
        void task.then(() => this.tasks.delete(task), () => this.tasks.delete(task));
        try {
            await Promise.race([task, expired]);
            this.stats.successes++;
        }
        catch (error) {
            this.stats.failures++;
            const e = publicError(c.signal.aborted ? c.signal.reason : error);
            if (!res.destroyed && !res.writableEnded) {
                if (!res.headersSent) {
                    if (e.status === 429)
                        res.setHeader('Retry-After', '60');
                    if (e.status === 401)
                        res.setHeader('WWW-Authenticate', 'Bearer');
                    if (!req.complete) {
                        res.setHeader('Connection', 'close');
                        res.once('finish', () => req.destroy());
                    }
                    json(res, e.status, e.body);
                }
                else
                    res.end('data: ' + JSON.stringify(e.body) + '\n\ndata: [DONE]\n\n');
            }
        }
        finally {
            clearTimeout(timer);
            res.off('close', abort);
            this.controllers.delete(c);
            this.stats.concurrent--;
        }
    }
    async route(req, res, signal, config) {
        const path = req.url ?? '';
        if (req.headers.origin)
            throw new ApiError(403, 'origin_denied', 'Browser cross-origin requests are disabled.');
        if (req.method === 'GET' && path === '/health') {
            json(res, 200, { status: 'ok' });
            return;
        }
        let client;
        try {
            client = this.manager.store.authenticate(req.headers.authorization);
        }
        catch (e) {
            this.limit.check('ip:' + req.socket.remoteAddress, config.requestsPerMinute);
            throw e;
        }
        this.limit.check('client:' + client, config.requestsPerMinute);
        if (req.method === 'GET' && path === '/v1/models') {
            const data = await catalog(this.ctx);
            signal.throwIfAborted();
            json(res, 200, { object: 'list', data });
            return;
        }
        if (req.method === 'GET' && path === '/v1/agent-presets') {
            const rows = await this.ctx.agentPresets.list();
            signal.throwIfAborted();
            json(res, 200, {
                object: 'list',
                data: rows.map((p) => ({
                    ...p,
                    is_default: p.id === this.ctx.agentPresets.defaultId,
                })),
            });
            return;
        }
        if (req.method === 'POST' && path === '/v1/chat/completions') {
            const q = parse(chatBody, await body(req, config.bodyBytes));
            const mode = parse(z.enum(['none', 'managed']), header(req, 'x-context-mode') ?? q.context_mode ?? config.defaultMode);
            const external = header(req, 'x-session-id');
            if (external && q.session_id && external !== q.session_id)
                invalid('session_id', 'Conflicting session identifiers.');
            if (external !== undefined)
                q.session_id = parse(identifier, external);
            const rawKey = header(req, 'idempotency-key');
            const key = rawKey === undefined ? undefined : parse(identifier, rawKey);
            const sid = q.session_id ??
                (key
                    ? digest(JSON.stringify([client, key])).slice(0, 40)
                    : randomUUID());
            if (mode === 'managed')
                res.setHeader('X-Session-Id', sid);
            if (mode === 'none' && key)
                invalid('Idempotency-Key', 'Idempotent replay requires managed mode.');
            const base = {
                id: 'chatcmpl-' + randomUUID(),
                created: Math.floor(Date.now() / 1000),
            };
            let model = q.model ??
                (mode === 'managed'
                    ? this.manager.store.find(client, sid)?.model
                    : undefined) ??
                config.defaultModel;
            const write = (value) => {
                signal.throwIfAborted();
                if (res.writableLength > 1024 * 1024)
                    throw new ApiError(503, 'slow_consumer', 'SSE consumer is too slow.');
                res.write('data: ' + JSON.stringify(value) + '\n\n');
            };
            const chunk = (delta, finish_reason) => write({
                ...base,
                object: 'chat.completion.chunk',
                model,
                choices: [{ index: 0, delta, finish_reason }],
            });
            const start = () => {
                if (!res.headersSent) {
                    res.writeHead(200, {
                        'Content-Type': 'text/event-stream; charset=utf-8',
                        'X-Accel-Buffering': 'no',
                    });
                    chunk({ role: 'assistant', content: '' }, null);
                }
            };
            const emit = (text) => {
                if (q.stream) {
                    start();
                    chunk({ content: text }, null);
                }
            };
            signal.throwIfAborted();
            let r;
            if (mode === 'managed')
                r = await this.manager.chat(client, sid, q, key, base, signal, emit, (id) => {
                    model = id;
                });
            else {
                const route = await select(this.ctx, model, q.reasoning_effort ??
                    (model === config.defaultModel ? config.defaultEffort : undefined), signal);
                const output = await oneShot(this.ctx, q, route, config.systemPrompt, signal, emit);
                r = { ...base, ...output, model };
            }
            signal.throwIfAborted();
            if (q.stream) {
                Object.assign(base, { id: r.id, created: r.created });
                model = r.model;
                if (!res.headersSent) {
                    start();
                    if (r.text)
                        chunk({ content: r.text }, null);
                }
                chunk({}, r.reason);
                res.end('data: [DONE]\n\n');
            }
            else
                json(res, 200, {
                    id: r.id,
                    object: 'chat.completion',
                    created: r.created,
                    model: r.model,
                    choices: [
                        {
                            index: 0,
                            message: { role: 'assistant', content: r.text },
                            finish_reason: r.reason,
                        },
                    ],
                    usage: r.usage,
                });
            return;
        }
        if (path === '/v1/sessions') {
            if (req.method === 'GET') {
                json(res, 200, {
                    object: 'list',
                    data: this.manager.store
                        .list(client)
                        .map((s) => this.manager.describe(s)),
                });
                return;
            }
            if (req.method === 'POST') {
                const q = parse(createBody, await body(req, config.bodyBytes, true)), id = q.session_id ?? randomUUID();
                const s = await this.manager.exclusive(client, id, () => this.manager.create(client, id, q, signal));
                signal.throwIfAborted();
                res.setHeader('X-Session-Id', id);
                json(res, 201, this.manager.describe(s));
                return;
            }
        }
        const match = /^\/v1\/sessions\/([\w.~-]{1,128})(?:\/(messages|reset|cancel|close))?$/.exec(path);
        if (match) {
            const id = match[1], action = match[2], s = this.manager.store.get(client, id);
            if (req.method === 'GET' && (!action || action === 'messages')) {
                json(res, 200, action
                    ? { object: 'list', data: s.messages }
                    : this.manager.describe(s));
                return;
            }
            if ((req.method === 'POST' && action && action !== 'messages') ||
                (req.method === 'DELETE' && !action)) {
                parse(z.strictObject({}), await body(req, config.bodyBytes, true));
                signal.throwIfAborted();
                const value = await this.manager.action(client, id, action ?? 'delete', signal);
                signal.throwIfAborted();
                json(res, 200, value);
                return;
            }
        }
        throw new ApiError(404, 'not_found', 'Endpoint not found.');
    }
}
