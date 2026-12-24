import * as hmUI from '@zos/ui'
import { back } from '@zos/router'
import { CONFIG } from '../lib/config.js'
import { engine } from '../lib/connect.js'
import { chapterAt, chapters, clock } from '../lib/library.js'
import { C, box, capsule, keepAwake, showError, text, touch } from '../lib/watch.js'

const PER_PAGE = 15

const view = {
  open() {
    this.widgets = []
    keepAwake()
    box(0, 0, 480, 480, 0, C.bg)
    text(110, 34, 260, 44, 32, C.text, 'Rozdziały')
    const s = engine() && engine().state()
    if (!s || !s.item) return
    this.list = chapters(s.item)
    this.now = chapterAt(this.list, s.part)
    this.draw(Math.floor(this.now / PER_PAGE) * PER_PAGE)
  },

  add(w) {
    this.widgets.push(w)
  },

  draw(from) {
    this.widgets.forEach((w) => hmUI.deleteWidget(w))
    this.widgets = []
    let y = 92
    const more = (label, to) => {
      this.add(capsule(120, y, 240, 60, label, C.circle, 0x242426, () => this.draw(to)))
      y += 74
    }
    if (from > 0) more('Wcześniejsze', from - PER_PAGE)
    this.list.slice(from, from + PER_PAGE).forEach((c, i) => {
      const on = from + i === this.now
      this.add(box(46, y, 388, 76, 22, on ? C.active : C.row))
      this.add(text(74, y, 236, 76, 26, on ? CONFIG.accent : C.text, c.name, { align: 'LEFT' }))
      this.add(text(314, y, 96, 76, 26, C.label, clock(c.d), { number: true }))
      this.add(
        touch(46, y, 388, 76, 'chapter', () => {
          if (engine()) engine().jump(c.part)
          back()
        })
      )
      y += 86
    })
    if (from + PER_PAGE < this.list.length) more('Dalsze', from + PER_PAGE)
    this.add(box(0, y, 480, 80, 0, C.bg))
  },
}

Page({
  build() {
    try {
      view.open()
    } catch (e) {
      showError(e)
    }
  },
})
