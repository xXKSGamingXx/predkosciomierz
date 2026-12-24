import { push } from '@zos/router'
import { covers, reload, want } from './covers.js'
import { CONFIG } from './config.js'
import { coverOf } from './look.js'
import { ask, now, position, recall } from './remote.js'
import { shared } from './shared.js'

// Wspólna część ekranów przy tarczy: pełnego i karty.
// Zegarek nie obiecuje tam połączenia z telefonem. Gdy telefon odpowiada, przyciski
// działają na miejscu. Gdy nie, przycisk otwiera apkę i ona wykonuje polecenie.
const PROBE_MS = 8000
const WAIT_MS = 2500
const POLL_MS = 5000
const OLD_MS = 15 * 60000

export const BUTTONS =
  CONFIG.kind === 'books'
    ? [
        ['back10', { do: 'skok', ms: -10000 }],
        ['fwd10', { do: 'skok', ms: 10000 }],
      ]
    : [
        ['prev', { do: 'poprzedni' }],
        ['next', { do: 'nastepny' }],
      ]

const SHORT = {
  pilot: 'Włącz Pilota w telefonie',
  brak: 'Nie ma jej w telefonie',
  cisza: 'Otwórz ją w telefonie',
}

export const openApp = () => push({ url: now() && !now().pusto ? 'page/player' : 'page/index' })

export function createGlance(draw) {
  let round = 0 // odpowiedzi sprzed zejścia z ekranu już nas nie obchodzą
  let timer
  let live = false
  let waiting = 0
  let asked = 0
  let error = ''
  let probe = null
  let tapped = false
  let wanted = ''

  const send = (q, ms) => {
    const mine = round
    waiting++
    return ask(q, ms).then((r) => {
      if (mine !== round) return false
      waiting--
      asked = Date.now()
      live = r.e !== 'telefon'
      error = r.e || ''
      show()
      return live
    })
  }

  const check = () => {
    probe = send({ do: 'stan' }, PROBE_MS)
  }

  function show() {
    const s = now()
    const known = s && !s.pusto
    // dawnego stanu nie udajemy: wiadomo, co grało, ale nie czy gra nadal
    const sure = !!known && (live || Date.now() - s.t0 < OLD_MS)
    const at = known ? position(s) : 0
    const v = { live, title: CONFIG.name, line: 'Dotknij, żeby otworzyć', playing: false, portion: 0, at: 0, all: 0 }
    if (known) {
      v.title = (CONFIG.kind === 'books' && s.b) || s.t
      v.line = (s.b === v.title ? s.t : s.a) || ''
      v.playing = sure && !!s.p && (live || !s.d || at < s.d)
      if (sure && s.d) Object.assign(v, { portion: at / s.d, at, all: s.d })
    } else if (live && s) v.line = 'Nic nie gra'
    if (SHORT[error]) v.line = SHORT[error]
    else if (known && live && s.blad) v.line = 'Telefon nie może tego zagrać'
    v.name = v.title
    v.key = known ? s.k : ''
    draw(v)
  }

  return {
    cover: (v, z) => coverOf(covers(), v.key, z, v.name),
    want(v, z) {
      if (!live || !v.key || wanted === v.key) return
      wanted = v.key
      want([[v.key, z]])
    },

    resume() {
      round++
      live = false
      waiting = 0
      error = ''
      tapped = false
      wanted = ''
      recall()
      reload()
      clearInterval(timer)
      timer = setInterval(() => {
        const s = now()
        const ended = live && s && s.p && s.d && position(s) >= s.d && Date.now() - asked > 1000
        if (!waiting && (ended || Date.now() - asked > POLL_MS)) check()
        else show()
      }, 1000)
      show()
      check()
    },

    pause() {
      round++
      clearInterval(timer)
    },

    tap(q) {
      const go = () => {
        const s = now()
        if (s && !s.pusto) {
          const at = position(s)
          const change = q.do === 'graj' ? { p: s.p ? 0 : 1 } : q.ms ? { at: Math.max(0, at + q.ms) } : {}
          shared().now = { ...s, at, t0: Date.now(), ...change }
        }
        send(q)
        show()
      }
      if (live) return go()
      if (tapped) return
      tapped = true
      const mine = round
      let done = false
      const finish = (ok) => {
        if (done || mine !== round) return
        done = true
        tapped = false
        if (ok) go()
        else push({ url: 'page/player', params: JSON.stringify({ q, at: Date.now() }) })
      }
      if (waiting && probe) probe.then(finish)
      else return finish(false)
      setTimeout(() => finish(false), WAIT_MS)
    },
  }
}
