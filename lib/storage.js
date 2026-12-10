import { DatabaseSync } from 'node:sqlite';
import { chmodSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { ApiError, completion, message, } from './openai/protocol.js';
export const digest = (value) => createHash('sha256').update(value).digest('hex');
const record = z.object({
    client: z.string(),
    id: z.string(),
    native: z.string(),
    preset: z.string().optional(),
    model: z.string(),
    effort: z.string().optional(),
    maxTokens: z.number().optional(),
    createdAt: z.number(),
    lastActiveAt: z.number(),
    dirty: z.boolean(),
    seq: z.number(),
    messages: z.array(message),
    fingerprints: z.array(z.string()),
    system: z.string(),
});
const summary = record.omit({
    messages: true,
    fingerprints: true,
    system: true,
});
export class Store {
    db;
    owner;
    constructor(dir) {
        mkdirSync(dir, { recursive: true, mode: 0o700 });
        this.owner = new DatabaseSync(join(dir, 'owner.sqlite'));
        try {
            this.owner.exec('BEGIN EXCLUSIVE');
            const file = join(dir, 'bridge.sqlite');
            this.db = new DatabaseSync(file);
            chmodSync(file, 0o600);
            this.db.exec(`PRAGMA synchronous=FULL;
        CREATE TABLE IF NOT EXISTS sessions(client TEXT,id TEXT,native TEXT UNIQUE,data TEXT NOT NULL,PRIMARY KEY(client,id));
        CREATE TABLE IF NOT EXISTS receipts(native TEXT,key TEXT,signature TEXT,result TEXT,PRIMARY KEY(native,key));
        CREATE TABLE IF NOT EXISTS clients(client TEXT PRIMARY KEY,hash TEXT UNIQUE NOT NULL);`);
        }
        catch (e) {
            this.owner.close();
            throw e;
        }
    }
    rotate(client) {
        const secret = 'dsh-' + randomBytes(32).toString('base64url');
        this.db
            .prepare('INSERT INTO clients VALUES(?,?) ON CONFLICT(client) DO UPDATE SET hash=excluded.hash')
            .run(client, digest(secret));
        return secret;
    }
    clients() {
        return this.db
            .prepare('SELECT client FROM clients ORDER BY client')
            .all()
            .map((row) => String(row.client));
    }
    authenticate(header) {
        const token = /^Bearer (dsh-[A-Za-z0-9_-]{43})$/i.exec(header ?? '')?.[1];
        const row = token &&
            this.db
                .prepare('SELECT client FROM clients WHERE hash=?')
                .get(digest(token));
        if (!row)
            throw new ApiError(401, 'invalid_api_key', 'A valid client API key is required.');
        return String(row.client);
    }
    find(client, id) {
        const row = this.db
            .prepare('SELECT data FROM sessions WHERE client=? AND id=?')
            .get(client, id);
        return row ? record.parse(JSON.parse(String(row.data))) : undefined;
    }
    get(client, id) {
        const row = this.find(client, id);
        if (!row)
            throw new ApiError(404, 'session_not_found', 'Session not found.');
        return row;
    }
    list(client) {
        const query = "SELECT json_remove(data, '$.messages', '$.fingerprints', '$.system') AS data FROM sessions";
        const rows = client === undefined
            ? this.db.prepare(query).all()
            : this.db.prepare(query + ' WHERE client=?').all(client);
        return rows
            .map((r) => summary.parse(JSON.parse(String(r.data))))
            .sort((a, b) => b.lastActiveAt - a.lastActiveAt);
    }
    save(s) {
        this.db
            .prepare('INSERT INTO sessions VALUES(?,?,?,?) ON CONFLICT(client,id) DO UPDATE SET native=excluded.native,data=excluded.data')
            .run(s.client, s.id, s.native, JSON.stringify(s));
    }
    receipt(native, key, signature) {
        const r = this.db
            .prepare('SELECT signature,result FROM receipts WHERE native=? AND key=?')
            .get(native, key);
        if (!r)
            return;
        if (r.signature !== signature)
            throw new ApiError(409, 'idempotency_conflict', 'Idempotency-Key was used with a different request.');
        return completion.parse(JSON.parse(String(r.result)));
    }
    commit(s, key, signature, result) {
        this.transaction(() => {
            this.save(s);
            if (key)
                this.db
                    .prepare('INSERT INTO receipts VALUES(?,?,?,?)')
                    .run(s.native, key, signature, JSON.stringify(result));
        });
    }
    replace(old, next) {
        this.transaction(() => {
            this.db.prepare('DELETE FROM receipts WHERE native=?').run(old.native);
            this.db.prepare('DELETE FROM sessions WHERE native=?').run(old.native);
            if (next)
                this.save(next);
        });
    }
    transaction(action) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            action();
            this.db.exec('COMMIT');
        }
        catch (e) {
            this.db.exec('ROLLBACK');
            throw e;
        }
    }
    close() {
        this.db.close();
        this.owner.close();
    }
}
