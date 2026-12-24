import { back } from '@zos/router'
import { BasePage } from '@zeppos/zml/base-page'
import { parseHost } from '../lib/klima.js'
import { C, ask, box, capsule, errorText, image, keepAwake, load, save, setMore, setText, showError, text, touch } from '../lib/watch.js'

const KEYS = ['1', '2', '3', '<', '4', '5', '6', ':', '7', '8', '9', '.']
const HINT = 'Adres serwera w domu'

const form = {
  open(page) {
    this.page = page
    this.closed = false
    this.value = load('host', '').replace(/:3002$/, '')
    keepAwake()
    box(0, 0, 480, 480, 0, C.bg)
    this.hint = text(70, 26, 340, 60, 22, C.label, HINT, { wrap: true })
    this.field = text(60, 84, 360, 52, 44, C.text, '', { number: true })
    KEYS.forEach((k, i) => this.key(k, 55 + (i % 4) * 95, 144 + Math.floor(i / 4) * 80))
    this.key('0', 116, 380)
    capsule(210, 380, 156, 72, 'Zapisz', 0x0a6fd8, 0x074f9a, () => this.submit())
    this.draw()
  },

  key(k, x, y) {
    box(x, y, 85, 72, 36, C.row)
    if (k === '<') image(x + 22, y + 16, 40, 'erase.png')
    else text(x, y, 85, 72, 44, C.text, k, { number: true })
    touch(x, y, 85, 72, 'key', () => this.press(k))
  },

  press(k) {
    if (k === '<') this.value = this.value.slice(0, -1)
    else if (this.value.length < 21) this.value += k
    this.say(HINT, C.label)
    this.draw()
  },

  say(value, color) {
    setMore(this.hint, { text: value, color })
  },

  draw() {
    setText(this.field, this.value || '0.0.0.0')
    setMore(this.field, { color: this.value ? C.text : 0x55555a })
  },

  submit() {
    const host = parseHost(this.value)
    if (!host) {
      this.say('To nie jest poprawny adres', C.warn)
      return
    }
    save('host', host)
    save('list', [])
    this.say('Sprawdzam…', C.label)
    ask(this.page, { method: 'klima.state', host }).then((r) => {
      if (this.closed) return
      if (r.error) {
        this.say('Zapisane, ale: ' + errorText(r).split('.')[0], C.warn)
        return
      }
      save('list', r.devices)
      back()
    })
  },

  close() {
    this.closed = true
  },
}

Page(
  BasePage({
    build() {
      try {
        form.open(this)
      } catch (e) {
        showError(e)
      }
    },
    onDestroy() {
      form.close()
    },
  })
)
