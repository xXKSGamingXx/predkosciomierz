import { CONFIG } from '../lib/config.js'
import { cardSize } from '../lib/card.js'
import { covers } from '../lib/covers.js'
import { BUTTONS, createGlance, openApp } from '../lib/glance.js'
import { tintOf } from '../lib/look.js'
import { C, box, boxOf, guard, image, setMore, setSrc, setText, text, touch } from '../lib/watch.js'

// Karta skrótu (przesunięcie w prawo).
const H = 206
let w = null
let glance

function build() {
  const { w: W, r } = cardSize(H)
  const back = box(0, 0, W, H, r, C.row)
  const cover = image(18, 18, 88, 'cover0s.png')
  const title = text(122, 22, W - 142, 42, 28, C.text, '', { align: 'LEFT' })
  const line = text(122, 64, W - 142, 32, 22, C.label, '', { align: 'LEFT' })
  touch(Math.round((W - 380) / 2), 10, 380, 104, 'card', openApp)

  const y = 156
  const size = CONFIG.kind === 'books' ? 64 : 80
  BUTTONS.forEach(([icon, q], i) => {
    const x = Math.round(W / 2 + (i ? 112 : -112) - size / 2)
    image(x, y - size / 2, size, icon + '.png')
    touch(x, y - size / 2, size, size, 'c' + size, () => glance.tap(q))
  })
  const x = Math.round(W / 2 - 36)
  image(x, y - 36, 72, 'mid_back.png')
  const main = image(x, y - 36, 72, 'mid_play.png')
  touch(x, y - 36, 72, 72, 'c72', () => glance.tap({ do: 'graj' }))
  w = { back, cover, title, line, main, W, r }
}

function draw(v) {
  if (!w) return
  setText(w.title, v.title)
  setText(w.line, v.line)
  const icon = v.playing ? 'mid_pause.png' : 'mid_play.png'
  if (w.icon !== icon) setSrc(w.main, (w.icon = icon))
  const src = glance.cover(v, 's')
  if (w.src !== src) {
    setSrc(w.cover, (w.src = src))
    setMore(w.back, { ...boxOf(0, 0, w.W, H, w.r), color: tintOf(covers(), v.key, v.name) })
  }
  glance.want(v, 's')
}

AppWidget({
  build: guard(() => {
    glance = createGlance(guard(draw))
    build()
    glance.resume()
  }),
  onResume: guard(() => glance && glance.resume()),
  onPause: guard(() => glance && glance.pause()),
  onDestroy: guard(() => glance && glance.pause()),
})
