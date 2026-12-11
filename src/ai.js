import { Chess } from 'chess.js'

let pending = null

export function cancelThink() {
  pending?.finish(null)
}

// Each search owns a worker. A reset kills the old search immediately, even
// if its alpha-beta loop is still running when the new duel begins.
export function think(moves, level = 2) {
  cancelThink()
  const history = moves.map(({ from, to, promotion }) => ({ from, to, promotion }))
  return new Promise(resolve => {
    let worker, timer, settled = false
    function finish(move) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      worker?.terminate()
      pending = null
      resolve(move)
    }
    function fallback() {
      if (settled) return
      // Keep a legal reply available if a browser refuses to launch a worker.
      try {
        const game = new Chess()
        for (const move of history) game.move(move)
        if (game.isGameOver()) return finish(null)
        const legal = game.moves({ verbose: true })
        const m = legal.find(move => move.san.endsWith('#')) ||
          legal.find(move => move.captured || move.promotion === 'q') || legal[0]
        finish(m.promotion ? { from: m.from, to: m.to, promotion: m.promotion } : { from: m.from, to: m.to })
      } catch { finish(null) }
    }
    pending = { finish }
    try {
      worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }) => data?.error ? fallback() : finish(data)
      worker.onerror = fallback
      timer = setTimeout(fallback, 1850)
      worker.postMessage({ history, level })
    } catch { fallback() }
  })
}
