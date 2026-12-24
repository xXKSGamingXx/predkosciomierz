import { connectStatus } from '@zos/ble'
import { shared } from './shared.js'

const TIMEOUT_MS = 20000

// Pytanie do telefonu. Zawsze oddaje obiekt, błąd ma pole e.
export function ask(q) {
  if (!connectStatus()) return Promise.resolve({ e: 'telefon' })
  let sent
  try {
    sent = shared().messaging.request({ method: 'pilot', params: q }, { timeout: TIMEOUT_MS })
  } catch (e) {
    return Promise.resolve({ e: 'telefon' })
  }
  return sent.then(
    (r) => {
      const x = r || { e: 'telefon' }
      const state = x.stan || ('vm' in x ? x : null)
      if (state) keep(state)
      return x
    },
    () => ({ e: 'telefon' })
  )
}

function keep(state) {
  state.t0 = Date.now()
  shared().now = state
}

export const now = () => shared().now || null

// Między pytaniami czas liczymy sami.
export function position(s) {
  const at = s.at + (s.p ? (Date.now() - s.t0) * (s.x || 1) : 0)
  return s.d ? Math.min(at, s.d) : at
}
