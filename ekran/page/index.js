import { GESTURE_LEFT, GESTURE_RIGHT, GESTURE_UP, offGesture, onGesture } from '@zos/interaction'
import { localStorage } from '@zos/storage'
import { createFrames } from '../lib/frames.js'
import { createLoop, describe } from '../lib/petla.js'
import { TEXTS, VERSION, ask } from '../lib/phone.js'
import { C, box, finger, glass, image, keepAwake, key, picture, remove, setSrc, setText, setVisible, text } from '../lib/watch.js'

const SCREEN = 466
const SLOW_MS = 5000 // po tylu pokazujemy, który krok łączenia trwa
const HINT_MS = 2500
const TAP = 14 // tyle pikseli palec może się przesunąć przy dotknięciu
const VIEWS = ['Cały ekran', 'Środek', 'Film u góry']
const SHARP = ['Płynniej', 'Normalnie', 'Ostrzej']

// Zwykła zmienna zamiast this: zegarek woła część funkcji bez niego.
let view = null

function createView() {
  let closed = false
  let timers = []
  let pic = null
  let pane = null
  let shape = ''
  let rect = null
  let controls = []
  let menu = []
  let note = []
  let hint = null
  let hintUntil = 0
  let state = { e: 'start' }
  let shown = ''
  let look = { tryb: 0, ostr: 1 }
  let pocket = false
  let sent = 0
  let gestureTimer
  let labels = null
  let opened = Date.now()
  let detail = null
  const frames = createFrames(draw, () => loop.ses, () => loop.arrived())
  const loop = createLoop(() => look, answered)

  // ---------- obraz ----------
  // Prostokąt wpisany w okrągły ekran, żeby nic ważnego nie wypadło za brzeg.
  function place(w, h) {
    if (look.tryb === 1) return { x: 0, y: 0, w: SCREEN, h: SCREEN }
    const k = (SCREEN + 6) / Math.sqrt(w * w + h * h)
    const pw = Math.round(w * k)
    const ph = Math.round(h * k)
    return { x: Math.round((SCREEN - pw) / 2), y: Math.round((SCREEN - ph) / 2), w: pw, h: ph }
  }

  function draw(f) {
    if (closed) return
    const now = f.w + 'x' + f.h + '/' + look.tryb
    if (pic && shape === now) setSrc(pic, f.src)
    else {
      const old = pic
      shape = now
      rect = place(f.w, f.h)
      pic = picture(rect, f.src)
      // gdyby zegarek pominął niewidoczną szybę, dotyk złapie sam obraz
      finger(pic, touched)
      if (old) remove([old, pane])
      pane = glass()
      finger(pane, touched)
      // przyciski i menu mają zostać nad obrazem
      drawControls()
      if (menu.length) openMenu()
    }
    if (shown) message()
  }

  function drawControls() {
    remove(controls)
    if (!rect) return
    // pionowy obraz zostawia miejsce po bokach, poziomy pod spodem
    const tall = rect.w < rect.h * 0.8
    const [a, b] = tall ? [[24, 204], [384, 204]] : [[158, 392], [250, 392]]
    controls = [key(a[0], a[1], 72, 'k_graj', () => push('graj')), key(b[0], b[1], 72, 'k_menu', openMenu)]
    if (hint) remove([hint.back, hint.text])
    hint = { back: box(100, 36, 280, 48, 24, 0x17181a), text: text(110, 36, 260, 48, 22, C.text, '') }
    showHint('', 0)
  }

  function showHint(value, ms = HINT_MS) {
    if (!hint) return
    hintUntil = Date.now() + ms
    setText(hint.text, value)
    setVisible(hint.back, !!value)
    setVisible(hint.text, !!value)
  }

  // ---------- komunikaty zamiast obrazu ----------
  function message() {
    const live = Date.now() - frames.last() < 6000 || (frames.last() && !state.e)
    // kolejne etapy: Zepp, Pilot, obraz
    const stage = state.ok ? 'Czekam na obraz…' : loop.alive() ? 'Łączę z Pilotem…' : 'Łączę z telefonem…'
    const what = live ? '' : state.e === 'start' || !state.e ? stage : state.e + (state.kod || '')
    if (detail && what) setText(detail, trail())
    if (what === shown) return
    shown = what
    remove(note)
    detail = null
    if (!what) return
    closeMenu()
    note.push(box(0, 0, 480, 480, 0, C.bg))
    note.push((detail = text(80, 376, 320, 50, 17, C.label, trail(), { wrap: true })))
    if (what === stage) {
      note.push(image(180, 122, 120, 'logo.png'))
      note.push(text(80, 262, 320, 48, 34, C.text, 'Ekran'))
      note.push(text(80, 310, 320, 36, 24, C.label, stage))
      return
    }
    const [title, more] = TEXTS[state.e] || TEXTS.blad
    if (state.kod) note.push(text(60, 80, 360, 110, 104, C.accent, state.kod, { number: true }))
    else note.push(image(200, 84, 80, 'logo_s.png'))
    note.push(text(60, 192, 360, 50, 34, C.text, title))
    note.push(text(70, 246, 340, 110, 25, C.label, more, { wrap: true }))
  }

  // ---------- polecenia ----------
  function push(co) {
    ask('pilot', { do: 'guzik', co }).then((r) => {
      if (closed) return
      if ('kieszen' in r) pocket = !!r.kieszen
      if (r.e === 'dotyk') showHint('Włącz dotyk w Pilocie')
      else if (r.e) showHint('Nie doszło')
      paintMenu()
    })
  }

  function gesture(q) {
    sent = Date.now()
    ask('pilot', { do: 'gest', ...q }).then((r) => {
      if (!closed && r.e) showHint(r.e === 'dotyk' ? 'Włącz dotyk w Pilocie' : 'Nie doszło')
    })
  }

  const share = (v) => Math.round(v * 1000) / 1000
  function touched(a, b) {
    if (!rect || menu.length) return
    const x = share((a.x - rect.x) / rect.w)
    const y = share((a.y - rect.y) / rect.h)
    const dx = b.x - a.x
    const dy = b.y - a.y
    if (Math.abs(dx) < TAP && Math.abs(dy) < TAP) return gesture({ x, y, ms: b.t - a.t > 600 ? 700 : 60 })
    // w prawo to wyjście z apki
    if (dx > Math.abs(dy)) return
    clearTimeout(gestureTimer)
    gesture({ x, y, x2: share((b.x - rect.x) / rect.w), y2: share((b.y - rect.y) / rect.h), ms: Math.max(80, Math.min(600, b.t - a.t)) })
  }

  // Gdy zegarek sam rozpozna gest, puszczenie palca może do nas nie dojść.
  function swiped(g) {
    if (g === GESTURE_RIGHT) return false
    if (!pic || menu.length) return true
    clearTimeout(gestureTimer)
    gestureTimer = setTimeout(() => {
      if (closed || Date.now() - sent < 500) return
      if (g === GESTURE_LEFT) gesture({ x: 0.85, y: 0.5, x2: 0.15, y2: 0.5, ms: 200 })
      else gesture(g === GESTURE_UP ? { x: 0.5, y: 0.75, x2: 0.5, y2: 0.2, ms: 200 } : { x: 0.5, y: 0.25, x2: 0.5, y2: 0.8, ms: 200 })
    }, 250)
    return true
  }

  // ---------- menu ----------
  function openMenu() {
    remove(menu)
    const keys = [
      ['ciszej', 'Ciszej', () => push('ciszej')],
      ['glosniej', 'Głośniej', () => push('glosniej')],
      ['wstecz', 'Wstecz', () => push('wstecz')],
      ['youtube', 'YouTube', () => push('youtube')],
      ['pulpit', 'Pulpit', () => push('pulpit')],
      ['kieszen', 'Kieszeń', () => push('kieszen')],
      ['kadr', '', () => change('tryb', VIEWS)],
      ['ostrosc', '', () => change('ostr', SHARP)],
      ['zamknij', 'Zamknij', closeMenu],
    ]
    menu.push(box(0, 0, 480, 480, 0, C.bg))
    labels = {}
    keys.forEach(([name, label, onClick], i) => {
      const cx = 122 + (i % 3) * 118
      const y = 54 + Math.floor(i / 3) * 122
      menu.push(key(cx - 38, y, 76, 'm_' + name, onClick))
      menu.push((labels[name] = text(cx - 58, y + 76, 116, 28, 20, C.label, label)))
    })
    menu.push((labels.speed = text(140, 424, 200, 28, 20, C.label, '')))
    paintMenu()
  }

  function paintMenu() {
    if (!menu.length) return
    setText(labels.kieszen, pocket ? 'Odblokuj' : 'Kieszeń')
    setText(labels.kadr, VIEWS[look.tryb])
    setText(labels.ostrosc, SHARP[look.ostr])
    const f = frames.fps()
    setText(labels.speed, f ? String(f).replace('.', ',') + ' kl./s' : '')
  }

  function change(what, names) {
    look[what] = (look[what] + 1) % names.length
    try {
      localStorage.setItem('widok', JSON.stringify(look))
    } catch (e) {
      // najwyżej nie zapamięta
    }
    paintMenu()
    loop.step()
  }

  function closeMenu() {
    remove(menu)
  }

  // ---------- łączność ----------
  const trail = () => (Date.now() - opened > SLOW_MS || (state.e && state.e !== 'start' && state.e !== 'kod') ? describe(VERSION, state.d) : '')

  function answered(r) {
    if (closed) return
    state = r
    if (r.p) frames.inline(r)
    message()
  }

  return {
    open() {
      try {
        look = { ...look, ...JSON.parse(localStorage.getItem('widok', '{}')) }
      } catch (e) {
        // zostają ustawienia domyślne
      }
      keepAwake()
      box(0, 0, 480, 480, 0, C.bg)
      message()
      frames.clean()
      getApp()._options.globalData.onFile = (file) => frames.receive(file)
      onGesture({ callback: swiped })
      this.resume()
    },
    resume() {
      timers.forEach((t) => clearInterval(t))
      let round = 0
      timers = [
        setInterval(() => frames.tick(), 20),
        setInterval(() => loop.step(), 250),
        setInterval(() => {
          message()
          if (hint && hintUntil && Date.now() > hintUntil) showHint('', (hintUntil = 0))
          if (round++ % 2) paintMenu()
        }, 700),
      ]
      loop.start()
    },
    pause() {
      timers.forEach((t) => clearInterval(t))
      timers = []
      loop.stop()
    },
    close() {
      this.pause()
      closed = true
      clearTimeout(gestureTimer)
      offGesture()
      getApp()._options.globalData.onFile = null
      frames.close()
    },
  }
}

Page({
  build() {
    try {
      view = createView()
      view.open()
    } catch (e) {
      text(70, 120, 340, 240, 24, C.warn, 'BŁĄD: ' + ((e && e.message) || e), { wrap: true })
    }
  },
  onResume() {
    if (view) view.resume()
  },
  onPause() {
    if (view) view.pause()
  },
  onDestroy() {
    if (view) view.close()
    view = null
  },
})
