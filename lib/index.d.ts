import type { Context } from '@deepseek-ai/cordis';
import { type BridgeConfig } from './config.js';
export { Config } from './config.js';
export declare const name = "dsh-openai-bridge";
export declare const inject: string[];
export declare function apply(ctx: Context, config: BridgeConfig): Promise<void>;
