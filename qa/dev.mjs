import { createServer } from 'vite'
let port = 4711
async function start() {
  const server = await createServer({ server: { port, strictPort: true, host: '127.0.0.1' } })
  try {
    await server.listen()
    server.printUrls()
  } catch (e) {
    await server.close()
    throw e
  }
}
try {
  await start()
} catch (e) {
  if (e.code !== 'EACCES') throw e
  port = 14711
  console.log('4711 reserved, using', port)
  await start()
}
