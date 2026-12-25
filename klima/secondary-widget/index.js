import * as hmUI from '@zos/ui'
import { createGlance, headline, openApp, openUnit } from '../lib/glance.js'
import { FULL } from '../lib/signal.js'
import { describe, modeOf, summary } from '../lib/klima.js'
import { C, box, boxOf, capsule, guard, image, setMore, setSrc, setText, text, touch } from '../lib/watch.js'

// Pełny ekran obok tarczy (przesunięcie w lewo). Do trzech klim w rzędach, więcej w kafelkach.
const MAX = 4
let glance
let status
let more
let key = null
let tiles = []

function row(d, y) {
  const w = {
    back: box(36, y, 408, 96, 48, C.row),
    circle: box(50, y + 14, 68, 68, 34, C.circle),
    icon: image(64, y + 28, 40, 'power.png'),
    name: text(134, y + 12, 200, 40, 30, C.text, '', { align: 'LEFT' }),
    info: text(134, y + 50, 206, 32, 22, C.label, '', { align: 'LEFT' }),
    room: text(340, y + 14, 88, 68, 50, C.text, '', { number: true }),
  }
  const taps = [
    touch(36, y, 408, 96, 'row', () => openUnit(d.mac)),
    touch(42, y + 6, 84, 84, 'circle', () => glance.toggle(d.mac)),
  ]
  return { ...w, spot: [50, y + 14], all: Object.values(w).concat(taps) }
}

function tile(d, x, y) {
  const w = {
    back: box(x, y, 176, 150, 40, C.row),
    circle: box(x + 12, y + 12, 68, 68, 34, C.circle),
    icon: image(x + 26, y + 26, 40, 'power.png'),
    room: text(x + 84, y + 14, 84, 64, 46, C.text, '', { number: true }),
    name: text(x + 16, y + 82, 146, 32, 24, C.text, '', { align: 'LEFT' }),
    info: text(x + 16, y + 111, 146, 28, 20, C.label, '', { align: 'LEFT' }),
  }
  const taps = [
    touch(x, y, 176, 150, 'tile', () => openUnit(d.mac)),
    touch(x + 4, y + 4, 84, 84, 'circle', () => glance.toggle(d.mac)),
  ]
  return { ...w, spot: [x + 12, y + 12], all: Object.values(w).concat(taps) }
}

function place(list, loading) {
  const now = loading ? 'load' : list.map((d) => d.mac).join()
  if (key === now) return
  key = now
  tiles.forEach((t) => t.all.forEach((w) => hmUI.deleteWidget(w)))
  tiles = []
  setText(more, '')
  if (loading) return
  const n = list.length
  tiles = list
    .slice(0, MAX)
    .map((d, i) => (n > 3 ? tile(d, 60 + (i % 2) * 184, 98 + Math.floor(i / 2) * 158) : row(d, (n > 2 ? 244 : 254) - n * 50 + i * 100)))
  if (!n) tiles = [{ all: [capsule(140, 206, 200, 68, 'Otwórz', C.circle, 0x242426, openApp)] }]
  setText(more, n > MAX ? '+ ' + (n - MAX) + ' w aplikacji' : '')
}

function draw(v) {
  place(v.list, v.phase === 'load')
  setText(status, headline(v, summary))
  tiles.forEach((t, i) => {
    const d = v.list[i]
    if (!d) return
    const on = d.on && !!d.s.Pow
    const mode = modeOf(d.s.Mod)
    setMore(t.circle, { ...boxOf(...t.spot, 68, 68, 34), color: on ? mode.color : C.circle })
    setSrc(t.icon, on ? 'mode_' + mode.icon + '.png' : 'power.png')
    setText(t.name, d.name)
    setText(t.info, d.on || v.list.length < 4 ? describe(d) : 'Nie odpowiada')
    setText(t.room, d.on && d.s.TemSen !== undefined ? d.s.TemSen + '°' : '--')
  })
}

SecondaryWidget({
  build: guard(() => {
    box(0, 0, 480, 480, 0, C.bg)
    text(120, 22, 240, 42, 32, C.text, 'Klima')
    status = text(100, 60, 280, 30, 22, C.label, '')
    more = text(140, 414, 200, 28, 20, C.label, '')
    touch(120, 18, 240, 76, 'head', openApp)
    glance = createGlance(FULL, guard(draw))
    glance.resume()
  }),
  onResume: guard(() => glance && glance.resume()),
  onPause: guard(() => glance && glance.pause()),
  onDestroy: guard(() => glance && glance.pause()),
})
