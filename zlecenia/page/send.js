import { BasePage } from '@zeppos/zml/base-page'
import { back } from '@zos/router'
import { write } from '../lib/input.js'
import { clean, errorText, remember, unsure } from '../lib/zlecenia.js'
import { C, ask, box, capsule, image, keepAwake, load, save, setMore, setSrc, setText, setVisible, showError, text, tick } from '../lib/watch.js'

const FRAMES = 12

// Jeden ekran: sprawdź tekst, wyślij, zobacz wynik.
const order = {
  open(page, value) {
    this.page = page
    this.closed = false
    this.text = clean(value)
    this.id = ''
    keepAwake()
    box(0, 0, 480, 480, 0, C.bg)
    this.title = text(110, 30, 260, 40, 26, C.label, '')
    this.body = text(56, 84, 368, 214, 28, C.text, '', { wrap: true })
    this.ring = image(180, 116, 120, 'load_0.png')
    this.mark = image(212, 148, 56, 'send.png')
    this.big = text(60, 252, 360, 44, 32, C.text, '')
    this.note = text(60, 296, 360, 72, 24, C.label, '', { wrap: true })
    this.main = capsule(110, 314, 260, 72, 'Wyślij', C.accent, C.press, () => this.send())
    this.edit = capsule(150, 396, 180, 56, 'Popraw', C.circle, 0x242426, () => this.change())
    this.done = capsule(140, 376, 200, 64, 'Gotowe', C.circle, 0x242426, () => back())
    this.show('check')
  },

  show(state, r) {
    this.state = state
    clearInterval(this.timer)
    const on = (w, v) => setVisible(w, v)
    const review = state === 'check' || state === 'error'
    on(this.body, review)
    on(this.main, review)
    on(this.edit, review)
    on(this.ring, state === 'load')
    on(this.mark, !review)
    on(this.big, !review)
    on(this.note, state === 'sent')
    on(this.done, state === 'sent')
    if (state === 'check') {
      setText(this.title, 'Sprawdź')
      const long = this.text.length
      const shown = long > 230 ? this.text.slice(0, 228) + '…' : this.text
      const size = long > 150 ? 24 : long > 70 ? 28 : 32
      setMore(this.body, { ...this.frame(size), color: C.text, text: shown })
    }
    if (state === 'error') {
      setText(this.title, 'Nie wysłano')
      if (unsure(r)) setText(this.title, 'Sprawdź')
      setMore(this.body, { ...this.frame(28), color: C.warn, text: errorText(r) })
    }
    if (state === 'load') {
      setText(this.title, '')
      setSrc(this.mark, 'send.png')
      setText(this.big, 'Wysyłam')
      let i = 0
      this.timer = setInterval(() => setSrc(this.ring, 'load_' + (++i % FRAMES) + '.png'), 100)
    }
    if (state === 'sent') {
      setText(this.title, '')
      setSrc(this.mark, 'check.png')
      setText(this.big, 'Wysłane')
      setText(this.note, 'Gdy zadanie się skończy, przyjdzie powiadomienie.')
    }
  },

  frame(size) {
    const p = (v) => Math.ceil((v * 466) / 480)
    return { x: p(56), y: p(84), w: p(368), h: p(214), text_size: p(size) }
  },

  change() {
    write(false, this.text, (value) => {
      const t = clean(value)
      if (this.closed || !t) return
      if (t !== this.text) this.id = ''
      this.text = t
      this.show('check')
    })
  },

  send() {
    if (this.state === 'load') return
    // ten sam numer przy ponowieniu: telefon nie wyśle tego samego dwa razy
    this.id = this.id || Date.now() + '-' + Math.floor(Math.random() * 1e6)
    this.show('load')
    ask(this.page, { method: 'wyslij', id: this.id, text: this.text }).then((r) => {
      if (r.ok) save('ostatnie', remember(load('ostatnie', []), this.text, Date.now()))
      if (this.closed) return
      tick()
      this.show(r.ok ? 'sent' : 'error', r)
    })
  },
}

Page(
  BasePage({
    onInit(params) {
      order.first = ''
      try {
        order.first = (typeof params === 'string' ? JSON.parse(params) : params).text
      } catch (e) {
        order.first = ''
      }
    },
    build() {
      try {
        order.open(this, order.first)
      } catch (e) {
        showError(e)
      }
    },
    onDestroy() {
      order.closed = true
      clearInterval(order.timer)
    },
  })
)
