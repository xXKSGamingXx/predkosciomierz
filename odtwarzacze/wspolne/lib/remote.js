import { connectStatus } from '@zos/ble'
import { readJson, writeJson } from './disk.js'
import { shared } from './shared.js'

const TIMEOUT_MS = 20000

// Pytanie do telefonu. Zawsze oddaje obiekt, błąd ma pole e.
export function ask(q, timeout = TIMEOUT_MS) {
  if (!connectStatus()) return Promise.resolve({ e: 'telefon' })
  let sent
  try {
    sent = shared().messaging.request({ method: 'pilot', params: q }, { timeout })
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
  const g = shared()
  g.now = state
  // ekrany przy tarczy zaczynają od tego, co grało ostatnio
  const mark = [state.t, state.b, state.k, state.p].join()
  if (g.kept !== mark && !state.pusto) {
    g.kept = mark
    writeJson('stan', state)
  }
}

// Apka i ekrany przy tarczy mogą działać osobno: bierzemy nowszy stan.
export function recall() {
  const g = shared()
  const s = readJson('stan', null)
  if (s && s.t0 && (!g.now || g.now.t0 < s.t0)) g.now = s
}

export const now = () => shared().now || null

// Między pytaniami czas liczymy sami.
export function position(s) {
  const at = s.at + (s.p ? (Date.now() - s.t0) * (s.x || 1) : 0)
  return s.d ? Math.min(at, s.d) : at
}
