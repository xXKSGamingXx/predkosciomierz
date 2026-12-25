import * as hmUI from '@zos/ui'
import { cardSize } from '../lib/card.js'
import { createGlance, headline, openApp } from '../lib/glance.js'
import { modeOf, summary } from '../lib/klima.js'
import { C, box, boxOf, capsule, guard, image, setMore, setSrc, setText, text, touch } from '../lib/watch.js'

// Karta skrótu (przesunięcie w prawo): do czterech klim, dotknięcie włącza i wyłącza.
const H = 200
const MAX = 4
let glance
let W
let status
let key = null
let units = []

function unit(d, x, width) {
  const cx = Math.round(x + width / 2)
  const w = {
    circle: box(cx - 34, 82, 68, 68, 34, C.circle),
    icon: image(cx - 20, 96, 40, 'power.png'),
    name: text(cx - width / 2 + 1, 154, width - 2, 28, 20, C.label, d.name),
  }
  const tap = touch(cx - 42, 74, 84, 84, 'circle', () => glance.toggle(d.mac))
  return { ...w, cx, all: Object.values(w).concat(tap) }
}

function place(list, loading) {
  const now = loading ? 'load' : list.map((d) => d.mac).join()
  if (key === now) return
  key = now
  units.forEach((u) => u.all.forEach((w) => hmUI.deleteWidget(w)))
  units = []
  if (loading) return
  const shown = list.slice(0, MAX)
  const width = Math.min(130, Math.floor((W - 24) / Math.max(1, shown.length)))
  const left = Math.round((W - width * shown.length) / 2)
  units = shown.map((d, i) => unit(d, left + i * width, width))
  if (!shown.length) units = [{ all: [capsule(W / 2 - 100, 96, 200, 68, 'Otwórz', C.circle, 0x242426, openApp)] }]
}

function draw(v) {
  place(v.list, v.phase === 'load')
  // na karcie jest mało miejsca
  setText(status, headline(v, summary).replace('Wszystkie wyłączone', 'Wyłączone'))
  units.forEach((u, i) => {
    const d = v.list[i]
    if (!d) return
    const on = d.on && !!d.s.Pow
    const mode = modeOf(d.s.Mod)
    setMore(u.circle, { ...boxOf(u.cx - 34, 82, 68, 68, 34), color: on ? mode.color : C.circle })
    setSrc(u.icon, on ? 'mode_' + mode.icon + '.png' : 'power.png')
  })
}

AppWidget({
  build: guard(() => {
    const size = cardSize(H)
    W = size.w
    box(0, 0, W, H, size.r, C.row)
    text(26, 16, 110, 44, 30, C.text, 'Klima', { align: 'LEFT' })
    status = text(136, 16, W - 162, 44, 22, C.label, '', { align: 'RIGHT' })
    touch(Math.round((W - 380) / 2), 8, 380, 60, 'top', openApp)
    glance = createGlance(
      { dot: [116, 32], ring: [W / 2 - 32, 74, 64, 'loads_'], title: [W / 2 - 140, 146, 280, 36, 24] },
      guard(draw)
    )
    glance.resume()
  }),
  onResume: guard(() => glance && glance.resume()),
  onPause: guard(() => glance && glance.pause()),
  onDestroy: guard(() => glance && glance.pause()),
})
