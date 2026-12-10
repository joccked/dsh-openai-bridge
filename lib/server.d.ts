import type { Context } from '@deepseek-ai/cordis';
import { Manager } from './agent/manager.js';
import type { Options } from './config.js';
export declare class BridgeServer {
    private ctx;
    readonly manager: Manager;
    private options;
    private listener?;
    private controllers;
    private limit;
    private tasks;
    readonly stats: {
        requests: number;
        successes: number;
        failures: number;
        concurrent: number;
    };
    constructor(ctx: Context, manager: Manager, options: () => Options);
    address(): {
        host: string;
        port: number;
    } | null;
    listen(host: string, port: number): Promise<void>;
    close(): Promise<void>;
    private serve;
    private route;
}
