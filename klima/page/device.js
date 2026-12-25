import { BasePage } from '@zeppos/zml/base-page'
import { MODES, Pending, clampTemp, describe, modeOf } from '../lib/klima.js'
import { FULL, createSignal, during } from '../lib/signal.js'
import {
  C, ask, box, boxOf, bye, errorText, image, keepAwake, load, save, setMore, setText, setVisible, showError, text, touch,
} from '../lib/watch.js'

const POLL_MS = 5000
const WHO = 'klima'
// kolejne dotknięcia + i - idą do serwera jednym poleceniem
const SEND_AFTER_MS = 600
// polecenie z ekranu przy tarczy traci ważność, żeby nie wykonało się drugi raz
const FRESH_MS = 15000

const EXTRAS = [
  { key: 'Quiet', icon: 'quiet', name: 'Cichy' },
  { key: 'Tur', icon: 'turbo', name: 'Turbo' },
  { key: 'SwUpDn', icon: 'swing', name: 'Wahanie' },
  { key: 'Lig', icon: 'light', name: 'Ekran' },
]
const FAN = ['A', '1', '2', '3', '4', '5']

const control = {
  open(page) {
    this.page = page
    this.closed = false
    this.busy = false
    this.queue = {}
    this.pending = new Pending()
    this.host = load('host', '')
    this.list = load('list', [])
    keepAwake()

    box(0, 0, 480, 480, 0, C.bg)
    this.name = text(110, 26, 260, 42, 30, C.text, '')
    this.info = text(90, 66, 300, 32, 24, C.label, '')

    this.ui = false
    this.signal = createSignal(FULL, () => this.refresh())
    this.resume()
  },

  // przyciski pojawiają się dopiero, gdy wiadomo, co z domem
  build() {
    if (this.ui) return
    this.ui = true
    this.minus = this.circle(34, 128, 84, 'minus', () => this.step(-1))
    this.plus = this.circle(362, 128, 84, 'plus', () => this.step(1))
    this.temp = text(124, 98, 232, 136, 136, C.text, '--', { number: true })
    this.room = text(90, 232, 300, 34, 24, C.label, '')

    this.modes = MODES.map((m, i) => this.circle(44 + i * 81, 280, 68, 'mode_' + m.icon, () => this.send({ Mod: m.id })))
    this.power = this.circle(196, 366, 88, 'power', () => this.send({ Pow: this.now().s.Pow ? 0 : 1 }))

    text(120, 490, 240, 36, 26, C.label, 'Nawiew')
    this.fan = FAN.map((label, i) => {
      const x = 30 + i * 71
      const back = box(x, 536, 65, 65, 32, C.circle)
      const num = text(x, 536, 65, 65, 36, C.text, label, { number: true })
      touch(x, 536, 65, 65, 'fan', () => this.send({ WdSpd: i, Quiet: 0, Tur: 0 }))
      return { back, num, x, y: 536, size: 65 }
    })
    this.extras = EXTRAS.map((e, i) => {
      const x = 52 + i * 100
      text(x - 12, 702, 100, 30, 22, C.label, e.name)
      return this.circle(x, 624, 76, e.icon, () => this.flip(e.key))
    })
    box(0, 732, 480, 90, 0, C.bg)

    this.note = box(30, 150, 420, 180, 40, 0x3a2a10)
    this.noteText = text(56, 158, 368, 164, 24, C.warn, '', { wrap: true })
    this.showNote('')
  },

  circle(x, y, size, icon, onClick) {
    const back = box(x, y, size, size, size / 2, C.circle)
    const inset = Math.round((size - 40) / 2)
    const img = image(x + inset, y + inset, 40, icon + '.png')
    touch(x, y, size, size, 'c' + size, onClick)
    return { back, img, x, y, size }
  },

  paint(c, color) {
    setMore(c.back, { ...boxOf(c.x, c.y, c.size, c.size, c.size / 2), color })
  },

  now() {
    const d = this.pending.apply(this.list, Date.now()).find((x) => x.mac === this.mac)
    return d || { mac: this.mac, name: '', on: false, s: {} }
  },

  // zmieniło się połączenie
  refresh() {
    if (this.signal.phase() === 'load') setText(this.name, this.now().name)
    else {
      this.build()
      this.draw()
    }
  },

  draw() {
    if (!this.ui) return
    const d = this.now()
    const s = d.s
    const on = d.on && !!s.Pow
    const mode = modeOf(s.Mod)
    const accent = on ? mode.color : C.circle
    setText(this.name, d.name)
    setText(this.info, during(this.signal.phase(), describe(d).replace(/ \d+°$/, '')))
    setMore(this.temp, { color: on ? C.text : C.label, text: d.on && s.SetTem ? String(s.SetTem) : '--' })
    setText(this.room, d.on && s.TemSen !== undefined ? 'W pokoju ' + s.TemSen + '°' : '')
    this.modes.forEach((c, i) => this.paint(c, on && MODES[i].id === mode.id ? mode.color : C.circle))
    this.paint(this.power, on ? 0x12904a : C.circle)
    this.fan.forEach((c, i) => this.paint(c, on && !s.Quiet && !s.Tur && s.WdSpd === i ? accent : C.circle))
    this.extras.forEach((c, i) => {
      const active = !!s[EXTRAS[i].key]
      this.paint(c, (on || EXTRAS[i].key === 'Lig') && d.on && active ? (on ? accent : 0x0a6fd8) : C.circle)
    })
  },

  step(by) {
    const d = this.now()
    if (!d.on || !d.s.SetTem) return
    const t = clampTemp(d.s.SetTem + by)
    if (t !== d.s.SetTem) this.send({ SetTem: t }, SEND_AFTER_MS)
  },

  flip(key) {
    const value = this.now().s[key] ? 0 : 1
    if (key === 'Quiet') this.send({ Quiet: value, Tur: 0 })
    else if (key === 'Tur') this.send({ Tur: value, Quiet: 0 })
    else this.send({ [key]: value })
  },

  send(values, wait = 0) {
    if (!this.now().on) return
    this.pending.set(this.mac, values, Date.now())
    Object.assign(this.queue, values)
    this.draw()
    clearTimeout(this.sendTimer)
    this.sendTimer = setTimeout(() => this.flush(), wait)
  },

  flush() {
    clearTimeout(this.sendTimer)
    const values = this.queue
    if (!Object.keys(values).length) return
    this.queue = {}
    ask(this.page, { method: 'klima.set', who: WHO, host: this.host, mac: this.mac, values }).then((r) => {
      if (this.closed) return
      if (r.error) {
        this.pending.drop(this.mac)
        this.draw()
        if (this.ui) this.showNote(errorText(r))
      } else if (this.ui) this.showNote('')
    })
  },

  poll() {
    if (this.busy) return
    this.busy = true
    this.signal.asked()
    ask(this.page, { method: 'klima.state', who: WHO, host: this.host }).then((r) => {
      this.busy = false
      if (this.closed) return
      if (!r.error) {
        this.list = r.devices
        save('list', r.devices)
        save('via', r.via)
      }
      this.signal.done(r)
      this.showNote(r.error ? errorText(r) : '')
      this.draw()
    })
  },

  showNote(value) {
    setText(this.noteText, value)
    setVisible(this.note, !!value)
    setVisible(this.noteText, !!value)
  },

  resume() {
    if (this.closed) return
    clearInterval(this.timer)
    this.timer = setInterval(() => this.poll(), POLL_MS)
    // drugie kółko tylko wtedy, gdy przycisków jeszcze nie ma
    if (!this.ui) this.signal.start()
    this.poll()
  },

  pause() {
    this.flush()
    clearInterval(this.timer)
    this.signal.stop()
  },

  close() {
    this.flush()
    this.closed = true
    clearInterval(this.timer)
    if (this.signal) this.signal.stop()
    bye(this.page, WHO)
  },
}

Page(
  BasePage({
    onInit(params) {
      control.mac = ''
      control.first = null
      try {
        const x = typeof params === 'string' ? JSON.parse(params) : params
        control.mac = x.mac
        if (x.set && Date.now() - x.at < FRESH_MS) control.first = x.set
      } catch (e) {
        control.mac = ''
      }
    },
    build() {
      try {
        control.open(this)
        if (control.first) control.send(control.first)
      } catch (e) {
        showError(e)
      }
    },
    onPause() {
      control.pause()
    },
    onResume() {
      if (control.signal) control.resume()
    },
    onDestroy() {
      control.close()
    },
  })
)
