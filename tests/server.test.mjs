import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { createGameServer } from '../server.mjs'

async function fixture(t, disconnectMs = 5000) {
  const server = createGameServer({ disconnectMs })
  const sockets = new Set()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    for (const ws of sockets) ws.terminate()
    await new Promise(resolve => server.close(resolve))
  })
  const addr = '127.0.0.1:' + server.address().port
  async function open(code = '', horse = 'b', key) {
    const ws = new WebSocket('ws://' + addr + '/ws')
    sockets.add(ws)
    const pending = []
    let wake
    ws.on('message', data => {
      pending.push(JSON.parse(data.toString()))
      wake?.()
    })
    await once(ws, 'open')
    const client = {
      ws,
      send(data) { ws.send(JSON.stringify(data)) },
      async expect(type) {
        if (!pending.length) {
          await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(Error('Sem resposta para ' + type)), 2500)
            wake = () => { clearTimeout(timer); wake = null; resolve() }
          })
        }
        const msg = pending.shift()
        assert.equal(msg.type, type, JSON.stringify(msg))
        if (msg.type === 'state') {
          client.state = msg.state
          return msg.state
        }
        return msg
      },
      act(type, move) {
        client.send({ type, gameId: client.state.gameId, ply: client.state.moves.length, move })
      }
    }
    client.send({ type: 'join', code, horse, key })
    return client
  }
  async function pair() {
    const white = await open()
    const host = await white.expect('seat')
    const waiting = await white.expect('state')
    assert.match(host.code, /^[A-HJ-NP-Z2-9]{6}$/)
    assert.equal(waiting.side, 'w')
    assert.equal(waiting.horses.b, null)
    const black = await open(host.code, 'g')
    const guest = await black.expect('seat')
    const a = await white.expect('state'), b = await black.expect('state')
    assert.deepEqual(a.horses, { w: 'b', b: 'g' })
    assert.deepEqual(b.connected, { w: true, b: true })
    assert.deepEqual(a, { ...b, side: 'w' })
    assert.equal(b.side, 'b')
    assert(!JSON.stringify(a).includes(guest.key))
    assert(!JSON.stringify(b).includes(host.key))
    return { white, black, host, guest }
  }
  return { open, pair, addr }
}

async function play(white, black, line) {
  for (const word of line.split(' ')) {
    const count = white.state.moves.length
    const player = count % 2 ? black : white
    const move = { from: word.slice(0, 2), to: word.slice(2, 4) }
    if (word[4]) move.promotion = word[4]
    player.act('move', move)
    const a = await white.expect('state'), b = await black.expect('state')
    assert.deepEqual(a, { ...b, side: 'w' })
    assert.equal(a.moves.length, count + 1)
    assert.deepEqual(a.moves.at(-1), move)
  }
}

test('Admissão, lance ilegal, turno, mate, revanche e desistência', async t => {
  const { open, pair } = await fixture(t)
  const { white, black, host } = await pair()
  const stranger = await open(host.code)
  assert.match((await stranger.expect('error')).message, /dois jogadores/)
  const impostor = await open(host.code, 'g', 'invalid')
  assert.match((await impostor.expect('error')).message, /expirou/)
  white.act('move', { from: 'e2', to: 'e6' })
  assert.match((await white.expect('error')).message, /ilegal/)
  black.act('move', { from: 'e7', to: 'e5' })
  assert.match((await black.expect('error')).message, /vez/)
  const gameId = white.state.gameId
  await play(white, black, 'f2f3 e7e5 g2g4 d8h4')
  assert.deepEqual(white.state.result, { winner: 'b', reason: 'Xeque-mate' })
  white.act('move', { from: 'a2', to: 'a3' })
  await white.expect('error')
  white.act('rematch')
  assert.deepEqual((await black.expect('state')).rematch, { w: true, b: false })
  await white.expect('state')
  black.act('rematch')
  await white.expect('state')
  await black.expect('state')
  assert.equal(white.state.result, null)
  assert.notEqual(white.state.gameId, gameId)
  assert.deepEqual(white.state.moves, [])
  white.send({ type: 'resign', gameId })
  await white.expect('error')
  white.act('resign')
  assert.deepEqual((await black.expect('state')).result, { winner: 'b', reason: 'Desistência' })
})

test('En passant, promoção a cavalo e roque em partidas separadas', async t => {
  const { pair } = await fixture(t)
  const games = [
    'e2e4 a7a6 e4e5 d7d5 e5d6 e7d6',
    'a2a4 h7h5 a4a5 h5h4 a5a6 h4h3 a6b7 h3g2 b7a8n',
    'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1'
  ]
  for (const line of games) {
    const { white, black } = await pair()
    await play(white, black, line)
    assert.equal(black.state.result, null)
  }
})

test('Empate por repetição tripla', async t => {
  const { pair } = await fixture(t)
  const { white, black } = await pair()
  await play(white, black, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8')
  assert.deepEqual(white.state.result, { winner: null, reason: 'Repetição tripla' })
})

test('Queda pausa a mesa, retomada preserva estado e saída voluntária encerra o duelo', async t => {
  const { open, pair } = await fixture(t)
  const { white, black, guest } = await pair()
  await play(white, black, 'd2d4 d7d5')
  black.ws.terminate()
  assert.equal((await white.expect('state')).connected.b, false)
  white.act('move', { from: 'c2', to: 'c4' })
  assert.match((await white.expect('error')).message, /desconectado/)
  const back = await open(guest.code, 'b', guest.key)
  await back.expect('seat')
  await white.expect('state')
  assert.equal((await back.expect('state')).horses.b, 'g')
  assert.deepEqual(back.state.moves, white.state.moves)
  await play(white, back, 'c2c4')
  back.act('leave')
  assert.deepEqual((await white.expect('state')).result, { winner: 'w', reason: 'Abandono' })
  const stale = await open(guest.code, 'g', guest.key)
  await stale.expect('error')
})

test('A desconexão prolongada encerra a partida e a sala expira', async t => {
  const { open, pair } = await fixture(t, 120)
  const { white, black, host } = await pair()
  white.ws.terminate()
  assert.equal((await black.expect('state')).result, null)
  assert.equal((await black.expect('state')).result.reason, 'Abandono')
  black.act('leave')
  await once(black.ws, 'close')
  const missing = await open(host.code)
  assert.match((await missing.expect('error')).message, /não encontrada/)
})
