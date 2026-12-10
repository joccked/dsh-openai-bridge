import type { Context } from '@deepseek-ai/cordis';
import type { Options } from './config.js';
import type { BridgeServer } from './server.js';
export declare function admin(ctx: Context, server: BridgeServer, options: () => Options, listenerError: () => boolean): void;
