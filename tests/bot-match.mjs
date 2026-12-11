// One complete duel through the production search function, with seeded move
// variety. Search depth depends on CPU speed, so no exact PGN is assumed.
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { chooseMove } from '../src/ai-worker.js'

const chess = new Chess()
const moves = []
const seed = 3001
let state = seed
const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
const levels = { w: 1, b: 2 }
let captures = 0, checks = 0, castles = 0, maxMs = 0
const start = performance.now()
while (!chess.isGameOver() && moves.length < 240) {
  const time = performance.now()
  const reply = chooseMove(moves, levels[chess.turn()], random)
  maxMs = Math.max(maxMs, Math.round(performance.now() - time))
  assert(reply, 'O bot interrompeu uma partida em curso.')
  const move = chess.move(reply)
  moves.push(reply)
  if (move.captured) captures++
  if (chess.isCheck()) checks++
  if (move.isKingsideCastle() || move.isQueensideCastle()) castles++
}
const winner = chess.isCheckmate() ? (chess.turn() === 'w' ? 'b' : 'w') : null
console.log(JSON.stringify({
  seed, levels, plies: moves.length, captures, checks, castles, winner,
  checkmate: chess.isCheckmate(), draw: chess.isDraw(), maxMs,
  elapsedMs: Math.round(performance.now() - start),
  history: chess.history().join(' ')
}, null, 2))
assert(chess.isGameOver(), 'A partida excedeu o limite de teste.')
