import { Link } from './klima.js'
import { C, box, boxOf, image, setMore, setSrc, setText, setVisible, text, tick } from './watch.js'

// Znak połączenia, taki sam na każdym ekranie. Dopóki nie ma połączenia, kręci się
// kółko. Potem zostaje kropka: zielona działa, mrugająca łączy, pomarańczowa nie działa.
const FRAMES = 12
const FRAME_MS = 100
const HINT_MS = 1500
const LATE_MS = 9000
const DOT = 14
const GREEN = 0x30d158
const DIM = 0x4a3410

// ostatnia udana odpowiedź, wspólna dla ekranów jednej apki
function memory() {
  try {
    return getApp()._options.globalData
  } catch (e) {
    return {}
  }
}

// place: { dot: [x, y], ring: [x, y, rozmiar, obrazek], house, title, hint, longMs }
export function createSignal(place, onPhase) {
  const link = new Link(place.longMs)
  const [rx, ry, size, name] = place.ring
  const ring = image(rx, ry, size, name + '0.png')
  const house = place.house ? image(rx + (size - 48) / 2, ry + (size - 48) / 2, 48, 'house.png') : null
  const title = text(...place.title, C.text, 'Łączę z domem')
  const hint = place.hint ? text(...place.hint, C.label, '') : null
  const dot = box(...place.dot, DOT, DOT, DOT / 2, C.bg)
  const loader = [ring, house, title, hint].filter(Boolean)
  let timer = null
  let frame = 0
  let phase = ''
  let begun = 0
  loader.forEach((w) => setVisible(w, false))

  const paint = (color) => setMore(dot, { ...boxOf(...place.dot, DOT, DOT, DOT / 2), color })

  function stop() {
    clearInterval(timer)
    timer = null
  }

  function show() {
    const now = Date.now()
    const next = link.phase(now)
    if (next !== phase) {
      phase = next
      loader.forEach((w) => setVisible(w, phase === 'load'))
      setVisible(dot, phase !== 'load')
      if (phase === 'ok') paint(GREEN)
      if (phase === 'bad') paint(C.warn)
      onPhase(phase)
    }
    if (phase === 'load') {
      setSrc(ring, name + (frame % FRAMES) + '.png')
      const wait = now - begun
      if (hint) setText(hint, wait > LATE_MS ? 'Trwa to dłużej niż zwykle' : wait > HINT_MS ? 'Poza domem włącza się VPN' : '')
    } else if (phase !== 'ok' && phase !== 'bad' && frame % 4 === 0) paint(frame % 8 ? DIM : C.warn)
    frame++
  }

  return {
    // wejście na ekran albo ponowna próba
    start(again) {
      begun = Date.now()
      link.start(begun, again ? 0 : memory().linkAt || 0)
      phase = ''
      show()
    },

    asked() {
      link.ask(Date.now())
      stop()
      timer = setInterval(show, FRAME_MS)
      show()
    },

    done(r) {
      const waited = phase === 'load' || phase === 'long' ? Date.now() - begun : 0
      link.done(r.error)
      if (!r.error) memory().linkAt = Date.now()
      stop()
      show()
      // po dłuższym czekaniu zegarek daje znać, że już można
      if (!r.error && waited > HINT_MS) tick()
    },

    stop,
    phase: () => phase,
  }
}

const PHASES = { slow: 'Łączę ponownie…', long: 'Dalej łączę…', retry: 'Łączę ponownie…' }

// Podpis pod nazwą: w trakcie łączenia zamiast zwykłego stanu.
export const during = (phase, usual) => PHASES[phase] || usual

export const FULL = {
  dot: [233, 8],
  ring: [180, 142, 120, 'load_'],
  house: true,
  title: [80, 280, 320, 44, 32],
  hint: [70, 326, 340, 36, 24],
}
