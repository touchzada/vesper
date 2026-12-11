// A seat is private to the tab. Only the short invite code belongs in a link.
export function connectRoom({ code = '', horse = 'g', onState, onError, onStatus }) {
  let room = String(code ?? '').trim().toUpperCase()
  let key, socket, state, retryTimer, stopped = false, retries = 0, firstFailure = 0
  const status = text => onStatus?.(text)
  const error = text => onError?.(text)
  const storeName = () => 'vesper-seat-' + room
  // A brand new tab must be able to accept the invite as a guest, even when
  // the browser cloned sessionStorage from the tab that created the room.
  if (room && performance.getEntriesByType?.('navigation')[0]?.type === 'reload') {
    try { key = sessionStorage.getItem(storeName()) } catch {}
  }
  function forget() {
    try { if (sessionStorage.getItem(storeName()) === key) sessionStorage.removeItem(storeName()) } catch {}
  }
  function start() {
    if (stopped) return
    state = null
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = socket = new WebSocket(protocol + '//' + location.host + '/ws')
    const timeout = setTimeout(() => ws.close(), 8000)
    ws.onopen = () => {
      if (stopped) return ws.close()
      ws.send(JSON.stringify({ type: 'join', code: room, horse, key }))
    }
    ws.onmessage = ({ data }) => {
      if (stopped) return
      const msg = JSON.parse(data)
      if (msg.type === 'seat') {
        clearTimeout(timeout)
        retries = firstFailure = 0
        room = msg.code
        key = msg.key
        try { sessionStorage.setItem(storeName(), key) } catch {}
        status('Conectado')
      } else if (msg.type === 'state') {
        state = msg.state
        onState?.(state)
      } else if (msg.type === 'error') {
        if (!state) {
          stopped = true
          forget()
        }
        error(msg.message)
      }
    }
    ws.onclose = ({ code }) => {
      clearTimeout(timeout)
      if (stopped) return
      if (code === 4001 || code === 4003) {
        stopped = true
        forget()
        error(code === 4001 ? 'Sala aberta em outra aba.' : 'A conexão foi encerrada.')
        return
      }
      firstFailure ||= Date.now()
      if (Date.now() - firstFailure > (key ? 60_000 : 7_000)) {
        stopped = true
        forget()
        error('Não foi possível conectar à sala. Confira sua conexão.')
        return
      }
      status('Reconectando…')
      retryTimer = setTimeout(start, Math.min(350 * 2 ** retries++, 3000))
    }
  }
  function action(type, move) {
    if (stopped || !state || socket?.readyState !== WebSocket.OPEN) {
      error('A sala está desconectada.')
      return false
    }
    socket.send(JSON.stringify({ type, gameId: state.gameId, ply: state.moves.length, move }))
    return true
  }
  start()
  return {
    move: move => action('move', move),
    resign: () => action('resign'),
    rematch: () => action('rematch'),
    close() {
      if (stopped) return
      stopped = true
      clearTimeout(retryTimer)
      forget()
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'leave' }))
      if (socket.readyState !== WebSocket.CONNECTING) socket.close()
    }
  }
}
