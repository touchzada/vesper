// Vesper — authoritative two-seat rooms and the production web client.
import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat, realpath } from 'node:fs/promises'
import { extname, isAbsolute, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { WebSocket, WebSocketServer } from 'ws'
import { Chess } from 'chess.js'

const dist = fileURLToPath(new URL('./dist/', import.meta.url))
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.wasm': 'application/wasm',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4',
  '.webm': 'video/webm', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8'
}
async function serve(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'same-origin')
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end()
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname)
    const name = pathname === '/' ? 'index.html' : pathname.slice(1)
    if (/[\\:\0]/.test(name) || name.split('/').includes('..')) throw Error()
    const file = await realpath(resolve(dist, name))
    const rel = relative(dist, file)
    if (isAbsolute(rel) || rel.startsWith('..' + sep)) throw Error()
    const info = await stat(file)
    if (!info.isFile()) throw Error()
    res.writeHead(200, {
      'Content-Type': types[extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': 'no-cache'
    })
    if (req.method === 'HEAD') return res.end()
    const stream = createReadStream(file)
    stream.on('error', () => res.destroy())
    res.once('close', () => stream.destroy())
    stream.pipe(res)
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Arquivo não encontrado.')
  }
}

const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const other = side => side === 'w' ? 'b' : 'w'
const send = (socket, data) => {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data))
}
function outcome(chess) {
  if (chess.isCheckmate()) return { winner: other(chess.turn()), reason: 'Xeque-mate' }
  if (chess.isStalemate()) return { winner: null, reason: 'Rei afogado' }
  if (chess.isInsufficientMaterial()) return { winner: null, reason: 'Material insuficiente' }
  if (chess.isThreefoldRepetition()) return { winner: null, reason: 'Repetição tripla' }
  if (chess.isDrawByFiftyMoves()) return { winner: null, reason: 'Regra dos 50 lances' }
  return null
}
function newMatch() {
  return {
    chess: new Chess(), gameId: randomUUID(), moves: [],
    result: null, rematch: { w: false, b: false }
  }
}
function broadcast(room) {
  const { code, w, b, gameId, moves, result, rematch } = room
  const shared = {
    code, gameId, moves, result, rematch,
    horses: { w: w.horse, b: b?.horse ?? null },
    connected: { w: !!w.socket, b: !!b?.socket }
  }
  for (const side of ['w', 'b']) {
    send(room[side]?.socket, { type: 'state', state: { ...shared, side } })
  }
}
function seat(horse) {
  return { horse, key: randomBytes(32).toString('hex'), socket: null, timer: null }
}

export function createGameServer({ disconnectMs = 60_000 } = {}) {
  const rooms = new Map()
  const http = createServer(serve)
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false })
  http.on('upgrade', (req, socket, head) => {
    if (req.url !== '/ws' || wss.clients.size >= 1024) return socket.destroy()
    const origin = req.headers.origin
    try {
      if (origin && new URL(origin).host !== req.headers.host) return socket.destroy()
    } catch { return socket.destroy() }
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws))
  })

  // Ping from the server: a backgrounded browser may throttle JS timers.
  const pulse = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) ws.terminate()
      else if (ws.readyState === WebSocket.OPEN) {
        ws.alive = false
        ws.ping()
      }
    }
  }, 15_000)
  pulse.unref()
  http.on('close', () => clearInterval(pulse))

  wss.on('connection', ws => {
    let room, side
    const error = message => send(ws, { type: 'error', message })
    const deny = message => { error(message); ws.close(4003) }
    const joinTimeout = setTimeout(() => ws.close(4003), 12_000)
    ws.alive = true
    ws.on('pong', () => { ws.alive = true })
    ws.on('error', () => ws.terminate())

    function join(msg) {
      if (msg.type !== 'join' || !['b', 'g'].includes(msg.horse) || typeof msg.code !== 'string') {
        return deny('Dados da sala inválidos.')
      }
      if (!msg.code && !msg.key) {
        if (rooms.size >= 512) return deny('Servidor cheio. Tente novamente em instantes.')
        let code
        do {
          code = Array.from({ length: 6 }, () => letters[randomInt(letters.length)]).join('')
        } while (rooms.has(code))
        room = { code, w: seat(msg.horse), b: null, ...newMatch() }
        rooms.set(code, room)
        side = 'w'
      } else {
        const existing = rooms.get(msg.code)
        if (!existing) return deny('Sala não encontrada. Confira o código.')
        if (msg.key) {
          side = ['w', 'b'].find(s => existing[s]?.key === msg.key)
          if (!side) return deny('A sessão desta sala expirou.')
        } else {
          if (existing.b) return deny('Esta sala já tem dois jogadores.')
          if (!existing.w.socket) return deny('O anfitrião está desconectado.')
          side = 'b'
          existing.b = seat(msg.horse)
        }
        room = existing
      }
      clearTimeout(joinTimeout)
      const player = room[side]
      clearTimeout(player.timer)
      player.socket?.close(4001)
      player.socket = ws
      send(ws, { type: 'seat', key: player.key, code: room.code })
      broadcast(room)
    }

    function disconnect(intentional) {
      clearTimeout(joinTimeout)
      if (!room || room[side].socket !== ws) return
      const player = room[side]
      player.socket = null
      function expire() {
        player.key = null
        if (room.b && !room.result) {
          room.result = { winner: other(side), reason: 'Abandono' }
        }
        if (!room.w.key && !room.b?.key) rooms.delete(room.code)
        else broadcast(room)
      }
      if (intentional) expire()
      else {
        player.timer = setTimeout(expire, disconnectMs)
        player.timer.unref()
        broadcast(room)
      }
    }
    ws.on('close', () => disconnect(false))
    let allowance = 30, refreshed = Date.now()
    ws.on('message', (bytes, binary) => {
      if (ws.readyState !== WebSocket.OPEN) return
      const now = Date.now()
      allowance = Math.min(30, allowance + (now - refreshed) / 150)
      refreshed = now
      if (binary || --allowance < 0) return ws.close(4003)
      let msg
      try { msg = JSON.parse(bytes.toString()) } catch { return error('Mensagem inválida.') }
      if (!msg || typeof msg !== 'object') return error('Mensagem inválida.')
      if (!room) return join(msg)
      if (room[side].socket !== ws) return
      if (msg.type === 'leave') {
        disconnect(true)
        ws.close(1000)
        return
      }
      if (msg.gameId !== room.gameId) return error('Esta partida já terminou.')
      if (!room.b) return error('Aguarde a entrada do adversário.')
      if (msg.type === 'resign' && !room.result) {
        room.result = { winner: other(side), reason: 'Desistência' }
      } else if (!room[other(side)].socket) {
        return error('O adversário está desconectado.')
      } else if (msg.type === 'rematch' && room.result) {
        room.rematch[side] = true
        if (room.rematch.w && room.rematch.b) Object.assign(room, newMatch())
      } else if (msg.type === 'move' && !room.result) {
        if (room.chess.turn() !== side) return error('Aguarde a sua vez.')
        if (msg.ply !== room.moves.length) return error('O tabuleiro mudou. Escolha outro lance.')
        const { from, to, promotion } = msg.move || {}
        const validSquare = s => typeof s === 'string' && /^[a-h][1-8]$/.test(s)
        if (!validSquare(from) || !validSquare(to) ||
          (promotion != null && !['q','r','b','n'].includes(promotion))) {
          return error('Lance inválido.')
        }
        try {
          const move = room.chess.move({ from, to, promotion })
          room.moves.push(move.promotion ? { from, to, promotion: move.promotion } : { from, to })
        } catch { return error('Lance ilegal.') }
        room.result = outcome(room.chess)
      } else return error('Ação indisponível nesta partida.')
      broadcast(room)
    })
  })
  return http
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createGameServer()
  const host = process.env.HOST || '0.0.0.0'
  server.listen(Number(process.env.PORT || 4186), host, () => {
    console.log('Vesper · http://localhost:' + server.address().port)
  })
}
