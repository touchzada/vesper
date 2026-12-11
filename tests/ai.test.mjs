import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { chooseMove } from '../src/ai-worker.js'

function position(line) {
  const game = new Chess()
  const moves = line.split(' ').map(san => game.move(san))
  return { game, moves }
}

test('O livro produz aberturas variadas e legais', () => {
  const { moves } = position('e4')
  const choices = new Set()
  for (let i = 0; i < 20; i++) {
    const { game } = position('e4')
    choices.add(game.move(chooseMove(moves, 2, () => i / 20)).san)
  }
  assert(choices.size >= 4)
})

test('Os três níveis encontram mate em um com as duas cores', () => {
  for (const level of [1, 2, 3]) {
    for (const line of ['f3 e5 g4', 'e4 e5 Qh5 Nc6 Bc4 Nf6']) {
      const { game, moves } = position(line)
      moves.push(game.move(chooseMove(moves, level, () => 0.2)))
      assert(game.isCheckmate())
      assert.equal(chooseMove(moves, level), null)
    }
  }
})

test('Recaptura, tempo de resposta e validade', t => {
  for (const level of [1, 2, 3]) {
    const { game, moves } = position('e4 d5 exd5')
    const start = performance.now()
    const reply = chooseMove(moves, level, () => 0.4)
    const elapsed = Math.round(performance.now() - start)
    t.diagnostic('Nível ' + level + ' · ' + elapsed + ' ms')
    assert.equal(game.move(reply).san, 'Qxd5')
    assert(elapsed < 2000)
  }
})
