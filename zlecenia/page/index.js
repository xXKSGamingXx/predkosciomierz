import { BasePage } from '@zeppos/zml/base-page'
import * as hmUI from '@zos/ui'
import { push } from '@zos/router'
import { canSpeak, write } from '../lib/input.js'
import { PRESETS, clean, when } from '../lib/zlecenia.js'
import { C, ask, box, image, keepAwake, load, save, showError, text, touch } from '../lib/watch.js'

const FRESH_MS = 15000
const ROW = 88
const TOP = 292

const confirm = (value) => {
  const t = clean(value)
  if (t) push({ url: 'page/send', params: JSON.stringify({ text: t }) })
}

const home = {
  open(page, start) {
    this.page = page
    this.closed = false
    this.rows = []
    keepAwake()
    box(0, 0, 480, 480, 0, C.bg)
    text(110, 28, 260, 44, 32, C.text, 'Zlecenia')
    const speak = canSpeak()
    if (speak) {
      this.big(92, 'mic', 'Powiedz', C.accent, () => this.write(true))
      this.big(252, 'keys', 'Napisz', C.circle, () => this.write(false))
    } else this.big(172, 'keys', 'Napisz', C.accent, () => this.write(false))
    this.draw()
    this.sync()
    if (start) setTimeout(() => !this.closed && this.write(start === 'mow' && speak), 300)
  },

  big(x, icon, label, color, onClick) {
    box(x, 88, 136, 136, 68, color)
    image(x + 40, 128, 56, icon + '.png')
    touch(x, 88, 136, 136, 'big', onClick)
    text(x - 10, 230, 156, 34, 24, C.label, label)
  },

  write(voice) {
    write(voice, '', confirm)
  },

  draw() {
    this.rows.forEach((w) => hmUI.deleteWidget(w))
    this.rows = []
    let y = TOP
    const header = (label) => {
      this.rows.push(text(100, y, 280, 36, 24, C.label, label))
      y += 46
    }
    if (load('gotowy', null) === false) {
      this.rows.push(text(60, y - 6, 360, 96, 24, C.warn, 'Wklej adres i token w ustawieniach Zleceń w Zepp.', { wrap: true }))
      y += 108
    }
    const recent = load('ostatnie', [])
    if (recent.length) {
      header('Ostatnie')
      recent.slice(0, 4).forEach((r) => (y = this.row(y, 'clock', r.text, when(r.at, Date.now()))))
      y += 14
    }
    header('Gotowe polecenia')
    load('gotowe', PRESETS).forEach((t) => (y = this.row(y, 'star', t)))
    this.rows.push(box(0, y, 480, 90, 0, C.bg))
  },

  row(y, icon, value, note) {
    this.rows.push(
      box(36, y, 408, ROW, 44, C.row),
      image(60, y + 26, 36, icon + '.png'),
      text(114, y + (note ? 10 : 0), 302, note ? 40 : ROW, 26, C.text, value, { align: 'LEFT' })
    )
    if (note) this.rows.push(text(114, y + 48, 302, 30, 22, C.label, note, { align: 'LEFT' }))
    this.rows.push(touch(36, y, 408, ROW, 'row', () => confirm(value)))
    return y + ROW + 10
  },

  // z telefonu: czy jest token i jakie są gotowe polecenia
  sync() {
    ask(this.page, { method: 'stan' }, FRESH_MS).then((r) => {
      if (this.closed || r.error) return
      const before = JSON.stringify([load('gotowy', null), load('gotowe', null)])
      save('gotowy', r.gotowy)
      save('gotowe', r.gotowe)
      if (before !== JSON.stringify([r.gotowy, r.gotowe])) this.draw()
    })
  },
}

Page(
  BasePage({
    onInit(params) {
      home.start = ''
      try {
        const x = typeof params === 'string' ? JSON.parse(params) : params
        if (x && Date.now() - x.at < 10000) home.start = x.co
      } catch (e) {
        home.start = ''
      }
    },
    build() {
      try {
        home.open(this, home.start)
      } catch (e) {
        showError(e)
      }
    },
    onResume() {
      if (home.rows && home.rows.length) home.draw()
    },
    onDestroy() {
      home.closed = true
    },
  })
)
