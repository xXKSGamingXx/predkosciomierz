import { CONFIG } from '../lib/config.js'
import { covers } from '../lib/covers.js'
import { BUTTONS, createGlance, openApp } from '../lib/glance.js'
import { clock, tintOf } from '../lib/look.js'
import { C, arc, box, boxOf, guard, image, setArc, setMore, setSrc, setText, text, touch } from '../lib/watch.js'

// Pełny ekran obok tarczy (przesunięcie w lewo).
const RING = [6, 10]
let w = null
let glance

function build() {
  const back = box(0, 0, 480, 480, 0, C.bg)
  arc(...RING, 1, C.track)
  const ring = arc(...RING, 0, CONFIG.accent)
  const cover = image(172, 40, 136, 'cover0b.png')
  const title = text(64, 184, 352, 44, 32, C.text, '')
  const line = text(70, 226, 340, 32, 23, C.label, '')
  touch(80, 32, 320, 228, 'open', openApp)

  const size = CONFIG.kind === 'books' ? 64 : 80
  BUTTONS.forEach(([icon, q], i) => {
    const x = (i ? 368 : 112) - size / 2
    image(x, 320 - size / 2, size, icon + '.png')
    touch(x, 320 - size / 2, size, size, 'c' + size, () => glance.tap(q))
  })
  image(192, 272, 96, 'play_back.png')
  const main = image(192, 272, 96, 'big_play.png')
  touch(192, 272, 96, 96, 'c96', () => glance.tap({ do: 'graj' }))
  const foot = text(140, 384, 200, 30, 22, C.label, '')
  w = { back, ring, cover, title, line, main, foot, portion: 0 }
}

function draw(v) {
  if (!w) return
  setText(w.title, v.title)
  setText(w.line, v.line)
  setText(w.foot, v.all ? clock(v.at) + ' / ' + clock(v.all) : '')
  const icon = v.playing ? 'big_pause.png' : 'big_play.png'
  if (w.icon !== icon) setSrc(w.main, (w.icon = icon))
  if (Math.abs(v.portion - w.portion) > 0.002) setArc(w.ring, ...RING, (w.portion = v.portion), CONFIG.accent)
  const src = glance.cover(v, 'b')
  if (w.src !== src) {
    setSrc(w.cover, (w.src = src))
    setMore(w.back, { ...boxOf(0, 0, 480, 480, 0), color: tintOf(covers(), v.key, v.name) })
  }
  glance.want(v, 'b')
}

SecondaryWidget({
  build: guard(() => {
    glance = createGlance(guard(draw))
    build()
    glance.resume()
  }),
  onResume: guard(() => glance && glance.resume()),
  onPause: guard(() => glance && glance.pause()),
  onDestroy: guard(() => glance && glance.pause()),
})
