import { push } from '@zos/router'
import { cardSize } from '../lib/card.js'
import { C, box, guard, image, text, touch } from '../lib/watch.js'

// Karta skrótu: od razu dyktowanie albo klawiatura.
const H = 200
const open = (co) => push({ url: 'page/index', params: JSON.stringify({ co, at: Date.now() }) })

AppWidget({
  build: guard(() => {
    const { w, r } = cardSize(H)
    const mid = Math.round(w / 2)
    box(0, 0, w, H, r, C.row)
    text(26, 14, w - 52, 44, 30, C.text, 'Zlecenia', { align: 'LEFT' })
    const item = (cx, icon, label, color, co) => {
      box(cx - 42, 64, 84, 84, 42, color)
      image(cx - 20, 86, 40, icon + '_s.png')
      text(cx - 70, 152, 140, 30, 22, C.label, label)
      touch(cx - 42, 64, 84, 84, 'c84', () => open(co))
    }
    item(mid - 84, 'mic', 'Powiedz', C.accent, 'mow')
    item(mid + 84, 'keys', 'Napisz', C.circle, 'pisz')
  }),
})
