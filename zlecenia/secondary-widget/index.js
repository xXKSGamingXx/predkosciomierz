import { push } from '@zos/router'
import { when } from '../lib/zlecenia.js'
import { C, box, guard, image, load, setText, text, touch } from '../lib/watch.js'

const open = (co) => push({ url: 'page/index', params: JSON.stringify({ co, at: Date.now() }) })
let last
let note

const draw = guard(() => {
  if (!last) return
  const r = load('ostatnie', [])[0]
  setText(last, r ? r.text : 'Powiedz, co mam zrobić')
  setText(note, r ? when(r.at, Date.now()) : '')
})

SecondaryWidget({
  build: guard(() => {
    box(0, 0, 480, 480, 0, C.bg)
    text(110, 40, 260, 44, 32, C.text, 'Zlecenia')
    const big = (x, icon, label, color, co) => {
      box(x, 116, 136, 136, 68, color)
      image(x + 40, 156, 56, icon + '.png')
      touch(x, 116, 136, 136, 'big', () => open(co))
      text(x - 10, 258, 156, 34, 24, C.label, label)
    }
    big(92, 'mic', 'Powiedz', C.accent, 'mow')
    big(252, 'keys', 'Napisz', C.circle, 'pisz')
    last = text(70, 326, 340, 40, 26, C.text, '')
    note = text(100, 366, 280, 32, 22, C.label, '')
    draw()
  }),
  onResume: draw,
})
