import { back } from '@zos/router'
import { CONFIG } from '../lib/config.js'
import { clock, errorText } from '../lib/look.js'
import { ask } from '../lib/remote.js'
import { layer } from '../lib/rows.js'
import { C, box, capsule, keepAwake, setText, showError, text, touch } from '../lib/watch.js'

// Rozdziały książki albo kolejka piosenek.
const createQueue = () => ({
  open() {
    this.layer = layer()
    keepAwake()
    box(0, 0, 480, 480, 0, C.bg)
    text(110, 34, 260, 44, 32, C.text, CONFIG.kind === 'books' ? 'Rozdziały' : 'Kolejka')
    this.status = text(90, 76, 300, 30, 22, C.label, '')
    this.load(-1)
  },

  load(from) {
    if (this.busy) return
    this.busy = true
    setText(this.status, 'Wczytuję…')
    ask({ do: 'kolejka', od: from }).then((r) => {
      this.busy = false
      if (this.closed) return
      setText(this.status, r.e || !r.n ? '' : r.i + 1 + ' z ' + r.n)
      if (r.e) {
        this.layer.clear()
        this.layer.add(text(60, 150, 360, 120, 27, C.text, errorText(r.e), { wrap: true }))
      } else this.draw(r)
    })
  },

  draw(r) {
    const l = this.layer
    l.clear()
    let y = 118
    const more = (label, to) => {
      l.add(capsule(120, y, 240, 60, label, C.circle, 0x242426, () => this.load(to)))
      y += 74
    }
    if (r.od > 0) more('Wcześniejsze', Math.max(0, r.od - r.size))
    for (const c of r.items) {
      const on = c.i === r.i
      l.add(box(46, y, 388, 76, 22, on ? C.active : C.row))
      l.add(text(74, y, c.d ? 236 : 330, 76, 26, on ? CONFIG.accentText : C.text, c.t, { align: 'LEFT' }))
      if (c.d) l.add(text(310, y, 100, 76, 24, C.label, clock(c.d), { number: true }))
      l.add(
        touch(46, y, 388, 76, 'chapter', () => {
          if (this.busy) return
          this.busy = true
          ask({ do: 'pozycja', i: c.i }).then(() => !this.closed && back())
        })
      )
      y += 86
    }
    if (r.od + r.items.length < r.n) more('Dalsze', r.od + r.items.length)
    l.add(box(0, y, 480, 80, 0, C.bg))
  },

  close() {
    this.closed = true
  },
})

Page({
  build() {
    try {
      this.view = createQueue()
      this.view.open()
    } catch (e) {
      showError(e)
    }
  },
  onDestroy() {
    if (this.view) this.view.close()
  },
})
