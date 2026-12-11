import { Chess } from 'chess.js'

const BOOK = [
  'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7',
  'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d4 e5d4',
  'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5 e1g1 d7d6',
  'e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d2d4 d6d5',
  'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6',
  'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5',
  'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 e4e5 f6d7 f2f4 c7c5',
  'e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 g1f3 e7e6 f1e2 c6c5',
  'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8',
  'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5',
  'd2d4 d7d5 g1f3 g8f6 c1f4 c7c5 e2e3 b8c6 c2c3 c8f5',
  'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5',
  'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8',
  'c2c4 e7e5 b1c3 g8f6 g2g3 d7d5 c4d5 f6d5 f1g2 d5b6',
  'c2c4 g8f6 b1c3 g7g6 g2g3 f8g7 f1g2 e8g8 g1f3 d7d6',
  'g1f3 d7d5 g2g3 g8f6 f1g2 c7c6 e1g1 c8f5 d2d3 e7e6',
  'g1f3 g8f6 d2d4 d7d5 c2c4 e7e6 b1c3 f8e7 c1g5 e8g8',
  'b1c3 d7d5 e2e4 d5e4 c3e4 g8f6 e4f6 e7f6 d2d4 f8d6'
].map(line => line.split(' '))
const VALUE = { p: 100, n: 323, b: 336, r: 509, q: 943, k: 20000 }
const MATE = 100000
const TIMEOUT = Symbol()
const square = n => 'abcdefgh'[n & 7] + (8 - (n >> 4))
function asMove(m) {
  const move = { from: square(m.from), to: square(m.to) }
  if (m.promotion) move.promotion = m.promotion
  return move
}

// chess.js 1.4.0 uses 0x88 squares. Its internal move objects avoid generating
// PGN and FEN strings for every search node. At the boundary only standard
// from/to/promotion objects cross to the game, which revalidates the move.
const squareBonus = {}
for (const type of Object.keys(VALUE)) {
  const scores = squareBonus[type] = new Int16Array(128)
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
    const rank = 7 - row
    const x = Math.abs(col - 3.5)
    const center = 7 - x - Math.abs(row - 3.5)
    scores[row * 16 + col] = VALUE[type] + Math.round({
      p: 6 * rank + (x <= 1 ? 9 * Math.min(rank - 1, 2) : 0) + (rank > 4 ? 15 * (rank - 4) : 0),
      n: 9 * center - (rank === 0 ? 12 : 0) - (x > 3 ? 12 : 0),
      b: 5 * center + (rank > 0 ? 12 : 0),
      r: (rank === 6 ? 26 : 0) - x * 2,
      q: center * 2 - Math.max(rank - 1, 0) * 2,
      k: (rank === 0 && (col === 6 || col === 2) ? 42 : 0) - rank * 13
    }[type])
  }
}
function evaluate(game) {
  let sum = 0, heavy = 0, whiteBishops = 0, blackBishops = 0
  let whites = 0, blacks = 0
  for (let i = 0; i < 120; i++) {
    if (i & 0x88) { i += 7; continue }
    const piece = game._board[i]
    if (!piece) continue
    const white = piece.color === 'w'
    const type = piece.type
    if (type === 'p') {
      const bit = 1 << (i & 7)
      if (white) {
        if (whites & bit) sum -= 18
        whites |= bit
      } else {
        if (blacks & bit) sum += 18
        blacks |= bit
      }
    } else if (type !== 'k') {
      heavy += VALUE[type]
      if (type === 'b') white ? whiteBishops++ : blackBishops++
    }
    sum += white ? squareBonus[type][i] : -squareBonus[type][i ^ 112]
  }
  if (whiteBishops >= 2) sum += 27
  if (blackBishops >= 2) sum -= 27
  if (heavy < 2000) {
    const center = s => 7 - Math.abs((s & 7) - 3.5) - Math.abs((s >> 4) - 3.5)
    sum += squareBonus.k[game._kings.b ^ 112] - squareBonus.k[game._kings.w]
    sum += 12 * (center(game._kings.w) - center(game._kings.b))
  }
  return game.turn() === 'w' ? sum : -sum
}
function priority(move, best) {
  if (best?.from === move.from && best.to === move.to && best.promotion === move.promotion) return 50000
  return (move.promotion ? VALUE[move.promotion] * 12 : 0) +
    (move.captured ? VALUE[move.captured] * 16 - Math.min(1000, VALUE[move.piece]) : 0) +
    (move.piece === 'k' && Math.abs(move.to - move.from) === 2 ? 100 : 0)
}
function order(moves, best) {
  for (const move of moves) move.order = priority(move, best)
  return moves.sort((a, b) => b.order - a.order)
}

export function chooseMove(history, level = 2, random = Math.random) {
  const start = performance.now()
  const game = new Chess()
  for (const move of history) game.move(move)
  if (game.isGameOver()) return null
  const strength = [1, 2, 3].includes(Number(level)) ? Number(level) : 2
  const deadline = start + [0, 95, 395, 1280][strength]
  const maxDepth = [0, 1, 3, 7][strength]
  const qDepth = [0, 0, 2, 4][strength]
  const legal = game._moves()
  if (legal.length === 1) return asMove(legal[0])
  const line = history.map(m => m.from + m.to)
  const book = BOOK.filter(moves => moves.length > line.length && line.every((m, i) => moves[i] === m))
  if (book.length && (strength > 1 || history.length < 4)) {
    const reply = book[Math.floor(random() * book.length)][history.length]
    const found = legal.find(m => square(m.from) + square(m.to) === reply)
    if (found) return asMove(found)
  }

  const cache = new Map()
  const counts = new Map(game._positionCount)
  let nodes = 0
  function search(depth, alpha, beta, ply) {
    if ((++nodes & 63) === 0 && performance.now() >= deadline) throw TIMEOUT
    const hash = game._hash
    const checked = game.isCheck()
    const draw = counts.get(hash) >= 3 || game._halfMoves >= 100 || game.isInsufficientMaterial()
    if (draw) return checked && game.isCheckmate() ? -MATE + ply : 0
    const entry = cache.get(hash)
    if (entry && entry.depth >= depth && entry.ply === ply) {
      if (entry.flag === 'exact') return entry.score
      if (entry.flag === 'lower' && entry.score >= beta) return entry.score
      if (entry.flag === 'upper' && entry.score <= alpha) return entry.score
    }
    let best = -Infinity, bestMove
    const originalAlpha = alpha
    let moves = game._moves()
    if (!moves.length) return checked ? -MATE + ply : 0
    // Extend forcing captures at the horizon to avoid hanging pieces. Never
    // stand pat under check, except at the hard cap for a checking sequence.
    if (depth <= 0) {
      if (depth <= -qDepth - (checked && strength > 1 ? 1 : 0)) return evaluate(game)
      if (!checked) {
        best = evaluate(game)
        if (best >= beta) return best
        alpha = Math.max(alpha, best)
        moves = moves.filter(m => m.captured || m.promotion)
      }
    }
    for (const move of order(moves, entry?.bestMove)) {
      game._makeMove(move)
      const childHash = game._hash
      const count = counts.get(childHash) || 0
      counts.set(childHash, count + 1)
      const value = -search(depth - 1, -beta, -alpha, ply + 1)
      counts.set(childHash, count)
      game._undoMove()
      if (value > best) {
        best = value
        bestMove = move
      }
      alpha = Math.max(alpha, best)
      if (alpha >= beta) break
    }
    if (depth > 0 && cache.size < 50000) {
      const flag = best <= originalAlpha ? 'upper' : best >= beta ? 'lower' : 'exact'
      cache.set(hash, { score: best, bestMove, depth, ply, flag })
    }
    return best
  }

  // Keep the last fully completed iteration when the budget expires.
  let answer = order(legal)[0]
  const noise = [0, 135, 28, 7][strength]
  const offsets = new Map(legal.map(move => [move, random() * noise]))
  for (let depth = 1; depth <= maxDepth; depth++) {
    let score = -Infinity, next
    try {
      for (const move of legal) {
        game._makeMove(move)
        const hash = game._hash
        const count = counts.get(hash) || 0
        counts.set(hash, count + 1)
        const value = -search(depth - 1, -Infinity, -score + noise, 1)
        counts.set(hash, count)
        game._undoMove()
        move.score = value + (Math.abs(value) > MATE - 100 ? 0 : offsets.get(move))
        if (move.score > score) {
          score = move.score
          next = move
        }
      }
    } catch (e) {
      if (e !== TIMEOUT) throw e
      break
    }
    answer = next
    legal.sort((a, b) => b.score - a.score)
    if (score > MATE - 100 || performance.now() >= deadline) break
  }
  return asMove(answer)
}

if (typeof self !== 'undefined') {
  self.onmessage = ({ data: { history, level } }) => {
    try { self.postMessage(chooseMove(history, level)) }
    catch { self.postMessage({ error: true }) }
  }
}
