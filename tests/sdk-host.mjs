// Isolated native host for optional language-client smoke tests.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { host } from './host.mjs'
const [program, ...args] = process.argv.slice(2)
if (!program) throw Error('Usage: node tests/sdk-host.mjs <program> [args...]')
const dir = await mkdtemp(join(tmpdir(), 'bridge-sdk-'))
const h = await host(dir)
try {
  const child = spawn(program, args, {
    stdio: 'inherit',
    env: {
      ...process.env,
      OPENAI_API_KEY: h.keys.alice,
      OPENAI_BASE_URL: h.url + '/v1',
      BRIDGE_MODEL: 'fixture/chat',
    },
  })
  const code = await new Promise((resolve, reject) => {
    child.once('exit', resolve)
    child.once('error', reject)
  })
  process.exitCode = code ?? 1
} finally {
  await h.close()
  await rm(dir, { recursive: true, force: true })
}
