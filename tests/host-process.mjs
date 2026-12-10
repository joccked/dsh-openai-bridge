import { host } from './host.mjs'
const h = await host(process.argv[2], {}, {})
process.send({ url: h.url })
process.once('message', async () => {
  await h.close()
  process.disconnect()
})
