import { isAbsolute, join } from 'node:path';
import { Store } from './storage.js';
import { Manager } from './agent/manager.js';
import { BridgeServer } from './server.js';
import { admin } from './admin.js';
import { settings } from './config.js';
export { Config } from './config.js';
export const name = 'dsh-openai-bridge';
export const inject = [
    'agents',
    'llm',
    'sessions',
    'sessionPersistence',
    'agentPresets',
    'systemPrompt',
];
export async function apply(ctx, config) {
    const profile = ctx.get('profileContext');
    const dir = config.dataDir ?? (profile && join(profile.dir, 'openai-bridge'));
    if (!dir || !isAbsolute(dir))
        throw new Error('Provide an absolute dataDir when running outside a DSH profile.');
    const store = new Store(dir);
    const options = () => settings(config);
    const manager = new Manager(ctx, store, options, join(dir, 'workspaces')), server = new BridgeServer(ctx, manager, options);
    let failed = false, disposed = false;
    let updating = Promise.resolve();
    function refresh() {
        updating = updating.then(async () => {
            if (disposed)
                return;
            const { enabled, host, port } = options();
            await server.close();
            failed = false;
            if (enabled)
                try {
                    await server.listen(host, port);
                }
                catch {
                    failed = true;
                    ctx.logger.warn('OpenAI Bridge could not bind the configured address.');
                }
        });
        return updating;
    }
    const binding = () => JSON.stringify([config.enabled.get(), config.host.get(), config.port.get()]);
    let current = binding();
    let sweeping = false;
    const timer = setInterval(() => {
        if (binding() !== current) {
            current = binding();
            void refresh();
        }
        if (!sweeping) {
            sweeping = true;
            void manager
                .sweep()
                .catch(() => ctx.logger.warn('Agent release failed.'))
                .finally(() => {
                sweeping = false;
            });
        }
    }, Math.min(1000, options().idleMs));
    timer.unref();
    ctx.effect(() => async () => {
        disposed = true;
        clearInterval(timer);
        await updating;
        await server.close();
        await manager.shutdown();
        store.close();
    }, 'bridge listener and handles');
    ctx.inject(['connection'], (child) => {
        admin(child, server, options, () => failed);
    });
    ctx.inject(['settings'], (child) => {
        child.effect(() => child.settings.configure({ auto: false }, ctx.fiber));
    });
    await refresh();
}
