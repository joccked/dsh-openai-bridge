import { z } from 'zod';
import { catalog, select } from './openai/catalog.js';
import { ApiError, identifier, invalid, parse, publicError, } from './openai/protocol.js';
const ns = 'dsh-openai-bridge';
const form = z.strictObject({
    enabled: z.boolean(),
    host: z.string().min(1),
    port: z.number().int().min(1).max(65535),
    defaultMode: z.enum(['none', 'managed']),
    defaultModel: z.string(),
    defaultEffort: z.string(),
    defaultPreset: z.string(),
    systemPrompt: z.string(),
    idleMs: z.number().int().positive(),
    maxAgents: z.number().int().positive(),
    timeoutMs: z.number().int().positive(),
    bodyBytes: z.number().int().positive(),
    requestsPerMinute: z.number().int().positive(),
});
export function admin(ctx, server, options, listenerError) {
    const manager = server.manager;
    async function dispatch(value) {
        const p = parse(z.object({ action: z.string() }), value);
        switch (p.action) {
            case 'overview':
                return {
                    options: options(),
                    revision: ctx
                        .get('settings')
                        ?.describe({ redactSecrets: true })
                        .find((d) => d.ns === ns)?.revision ?? 0,
                    clients: manager.store.clients(),
                    sessions: manager.store.list().map((s) => manager.describe(s)),
                    address: server.address(),
                    listenerError: listenerError(),
                    activeAgents: manager.count,
                    stats: { ...server.stats },
                };
            case 'catalog': {
                const rows = await catalog(ctx);
                const models = await Promise.all(rows.map(async (m) => {
                    const info = await ctx.llm.resolveModelInfo(m.owned_by, m.model);
                    return {
                        ...m,
                        efforts: info.reasoning?.efforts.map((e) => ({
                            id: e.id,
                            name: e.name,
                        })) ?? [],
                    };
                }));
                return {
                    models,
                    presets: (await ctx.agentPresets.list()).map((p) => ({
                        id: p.id,
                        name: p.name ?? p.id,
                        broken: p.broken ?? '',
                    })),
                };
            }
            case 'save': {
                const q = parse(z.object({ options: form, revision: z.number().int() }), value);
                if (q.options.defaultModel)
                    await select(ctx, q.options.defaultModel, q.options.defaultEffort);
                else if (q.options.defaultEffort)
                    invalid('defaultEffort', 'Select a model first.');
                if (q.options.defaultPreset &&
                    !(await ctx.agentPresets.list()).some((p) => p.id === q.options.defaultPreset && !p.broken))
                    invalid('defaultPreset', 'Preset unavailable.');
                const settings = ctx.get('settings');
                if (!settings)
                    throw new ApiError(503, 'settings_unavailable', 'Profile settings service is unavailable.');
                try {
                    await settings.update(ns, q.options, q.revision);
                }
                catch {
                    throw new ApiError(409, 'settings_write_failed', 'Settings changed or the profile rejected this update. Refresh before retrying.');
                }
                return true;
            }
            case 'rotate':
                return {
                    key: manager.store.rotate(parse(z.object({ client: identifier }), value).client),
                };
            case 'session': {
                const q = parse(z.object({
                    client: identifier,
                    id: identifier,
                    op: z.enum(['details', 'cancel', 'close', 'reset', 'delete']),
                }), value);
                if (q.op === 'details') {
                    const s = manager.store.get(q.client, q.id);
                    return { ...manager.describe(s), messages: s.messages };
                }
                return manager.action(q.client, q.id, q.op);
            }
            default:
                invalid('action', 'Unknown management operation.');
        }
    }
    ctx.connection.fetch.register({
        path: '/api/' + ns,
        methods: ['POST'],
        requestBody: 'buffered',
        fetch: async (req) => {
            let rpcId = 'invalid-request';
            try {
                const envelope = parse(z.object({
                    type: z.literal('client-request'),
                    rpcId: z.string(),
                    method: z.literal(ns),
                    payload: z.unknown(),
                }), await req.json());
                rpcId = envelope.rpcId;
                return Response.json({
                    type: 'server-response',
                    rpcId,
                    result: { ok: true, value: await dispatch(envelope.payload) },
                }, { headers: { 'Cache-Control': 'no-store' } });
            }
            catch (e) {
                const error = publicError(e).body.error;
                return Response.json({
                    type: 'server-response',
                    rpcId,
                    result: {
                        ok: false,
                        error: { code: error.code, message: error.message, details: {} },
                    },
                }, { headers: { 'Cache-Control': 'no-store' } });
            }
        },
    });
}
