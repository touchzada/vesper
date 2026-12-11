// Optional browser integration test. Runs independently of any live game and
// serves the exact worker and network modules via a loopback-only Vite server.
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { createGameServer } from '../server.mjs'

const backend = createGameServer()
backend.listen(0, '127.0.0.1')
await once(backend, 'listening')
const vite = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vesper-network-tests',
  plugins: [{
    name: 'room-test',
    configureServer(server) {
      server.middlewares.use('/test-room', (_req, res) => {
        res.writeHead(200, { 'Content-Type': 'text/html' })
        res.end('<title>Vesper QA</title><link rel="icon" href="data:,">')
      })
    }
  }],
  server: {
    host: '127.0.0.1', port: 0, hmr: false,
    proxy: { '/ws': { target: 'ws://127.0.0.1:' + backend.address().port, ws: true } }
  }
})
let browser
const errors = []
try {
  await vite.listen()
  const url = 'http://127.0.0.1:' + vite.httpServer.address().port + '/test-room'
  browser = await chromium.launch()
  async function player(code, horse) {
    const page = await browser.newPage()
    page.on('pageerror', e => errors.push(String(e)))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    await page.goto(url)
    await page.evaluate(async ({ code, horse }) => {
      const { connectRoom } = await import('/src/network.js')
      const NativeSocket = window.WebSocket
      window.WebSocket = class extends NativeSocket {
        constructor(...args) { super(...args); window.currentSocket = this }
      }
      window.messages = []
      window.game = connectRoom({
        code, horse,
        onState: s => { window.snapshot = s },
        onStatus: msg => window.messages.push(msg),
        onError: msg => console.error(msg)
      })
    }, { code, horse })
    await page.waitForFunction(() => !!window.snapshot, null, { timeout: 5000 })
    return page
  }
  const white = await player('', 'b')
  const black = await player(await white.evaluate(() => snapshot.code), 'g')
  await white.waitForFunction(() => snapshot.connected.b)
  await white.evaluate(() => currentSocket.close())
  await black.waitForFunction(() => !snapshot.connected.w)
  await black.waitForFunction(() => snapshot.connected.w)
  assert.deepEqual(await white.evaluate(() => messages), ['Conectado', 'Reconectando…', 'Conectado'])
  for (const [i, m] of ['f2f3', 'e7e5', 'g2g4', 'd8h4'].entries()) {
    await (i % 2 ? black : white).evaluate(s => game.move({ from: s.slice(0, 2), to: s.slice(2) }), m)
    await Promise.all([white, black].map(p => p.waitForFunction(n => snapshot.moves.length === n, i + 1)))
  }
  assert.equal(await black.evaluate(() => snapshot.result.winner), 'b')
  await Promise.all([white, black].map(p => p.evaluate(() => game.rematch())))
  await white.waitForFunction(() => !snapshot.result)
  await white.evaluate(() => game.close())
  await black.waitForFunction(() => snapshot.result?.reason === 'Abandono')
  await black.evaluate(() => game.close())
  const { stopped, reply, elapsed } = await white.evaluate(async () => {
    const { think, cancelThink } = await import('/src/ai.js')
    const moves = ['e2e4', 'd7d5', 'e4d5'].map(x => ({ from: x.slice(0, 2), to: x.slice(2) }))
    const pending = think(moves, 3)
    cancelThink()
    const stopped = await pending
    const start = performance.now()
    const reply = await think(moves, 3)
    return { stopped, reply, elapsed: Math.round(performance.now() - start) }
  })
  assert.equal(stopped, null)
  assert.deepEqual(reply, { from: 'd8', to: 'd5' })
  assert(elapsed >= 1100 && elapsed < 1850, 'Worker não respondeu no tempo esperado (' + elapsed + ' ms)')
  assert.deepEqual(errors, [])
  console.log('Dois contextos Chromium · retomada, mate, revanche, abandono e IA validados · ' + elapsed + ' ms')
} finally {
  if (errors.length) console.error(errors)
  await browser?.close()
  await vite.close()
  backend.close()
}
