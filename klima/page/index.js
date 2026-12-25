import * as hmUI from '@zos/ui'
import { push } from '@zos/router'
import { BasePage } from '@zeppos/zml/base-page'
import { Pending, describe, modeOf, summary } from '../lib/klima.js'
import { FULL, createSignal, during } from '../lib/signal.js'
import {
  C, ask, box, boxOf, bye, capsule, errorText, image, keepAwake, load, save, setMore, setSrc, setText, setVisible, showError, text, touch,
} from '../lib/watch.js'

const POLL_MS = 5000
const TOP = 122
const STEP = 106
const WHO = 'lista'

const home = {
  open(page) {
    this.page = page
    this.closed = false
    this.busy = false
    this.via = load('via', '')
    this.pending = new Pending()
    this.rows = []
    this.footer = []
    this.key = ''
    this.host = load('host', '')
    this.list = load('list', [])
    keepAwake()

    box(0, 0, 480, 480, 0, C.bg)
    text(120, 28, 240, 44, 34, C.text, 'Klima')
    this.status = text(80, 74, 320, 34, 24, C.label, '')
    this.message = text(50, 112, 380, 184, 24, C.warn, '', { wrap: true })
    this.retry = capsule(110, 300, 260, 64, 'Spróbuj ponownie', 0x0a6fd8, 0x074f9a, () => this.again())
    this.address = capsule(130, 376, 220, 60, 'Adres serwera', C.circle, 0x242426, () => this.openServer())
    this.showMessage('')
    this.signal = createSignal(FULL, () => this.refresh())
    this.resume()
  },

  resume() {
    if (this.closed) return
    this.host = load('host', '')
    clearInterval(this.timer)
    this.timer = setInterval(() => this.poll(), POLL_MS)
    if (this.host) {
      this.signal.start()
      this.poll()
    } else {
      setText(this.status, '')
      this.showMessage('Podaj adres serwera Klima, ten sam co w przeglądarce.')
    }
  },

  pause() {
    clearInterval(this.timer)
    this.signal.stop()
  },

  openServer() {
    push({ url: 'page/server' })
  },

  // po błędzie, na życzenie: od nowa z kółkiem
  again() {
    this.showMessage('')
    this.signal.start(true)
    if (this.busy) this.signal.asked()
    this.poll()
  },

  // zmieniło się połączenie
  refresh() {
    const phase = this.signal.phase()
    if (phase === 'load') {
      this.clearRows()
      this.showMessage('')
      setText(this.status, '')
    } else if (phase === 'ok' || phase === 'slow') this.draw()
    else setText(this.status, during(phase, 'Brak połączenia'))
  },

  poll() {
    if (this.busy || !this.host) return
    this.busy = true
    this.signal.asked()
    ask(this.page, { method: 'klima.state', who: WHO, host: this.host }).then((r) => {
      this.busy = false
      if (this.closed) return
      if (r.error) {
        this.offline(r)
        return
      }
      this.list = r.devices
      this.via = r.via
      save('list', r.devices)
      save('via', r.via)
      this.showMessage('')
      this.signal.done(r)
      this.draw()
    })
  },

  offline(r) {
    this.clearRows()
    this.signal.done(r)
    this.showMessage(errorText(r))
  },

  showMessage(value) {
    setText(this.message, value)
    for (const w of [this.message, this.retry, this.address]) setVisible(w, !!value)
    if (value && !this.host) setVisible(this.retry, false)
  },

  clearRows() {
    for (const r of this.rows) r.all.forEach((w) => hmUI.deleteWidget(w))
    this.footer.forEach((w) => hmUI.deleteWidget(w))
    this.rows = []
    this.footer = []
    this.key = ''
  },

  build(list) {
    this.clearRows()
    this.key = list.map((d) => d.mac).join()
    this.rows = list.map((d, i) => {
      const y = TOP + i * STEP
      const row = {
        back: box(36, y, 408, 96, 48, C.row),
        circle: box(50, y + 14, 68, 68, 34, C.circle),
        icon: image(64, y + 28, 40, 'power.png'),
        name: text(134, y + 12, 200, 40, 30, C.text, d.name, { align: 'LEFT' }),
        info: text(134, y + 50, 206, 32, 22, C.label, '', { align: 'LEFT' }),
        room: text(340, y + 14, 88, 68, 50, C.text, '', { number: true }),
      }
      const open = touch(36, y, 408, 96, 'row', () =>
        push({ url: 'page/device', params: JSON.stringify({ mac: d.mac }) })
      )
      const power = touch(42, y + 6, 84, 84, 'circle', () => this.toggle(d.mac))
      row.all = Object.keys(row).map((k) => row[k]).concat([open, power])
      return row
    })
    const y = TOP + list.length * STEP + 12
    this.footer = [
      capsule(90, y, 300, 66, 'Wyłącz wszystkie', C.circle, 0x242426, () => this.allOff()),
      capsule(120, y + 80, 240, 62, 'Adres serwera', C.circle, 0x242426, () => this.openServer()),
      box(0, y + 142, 480, 70, 0, C.bg),
    ]
  },

  draw() {
    const list = this.pending.apply(this.list, Date.now())
    if (this.key !== list.map((d) => d.mac).join()) this.build(list)
    setText(this.status, during(this.signal.phase(), summary(list, this.via)))
    list.forEach((d, i) => {
      const row = this.rows[i]
      const on = d.on && !!d.s.Pow
      const mode = modeOf(d.s.Mod)
      setSrc(row.icon, on ? 'mode_' + mode.icon + '.png' : 'power.png')
      setMore(row.circle, { ...boxOf(50, TOP + i * STEP + 14, 68, 68, 34), color: on ? mode.color : C.circle })
      setText(row.name, d.name)
      setText(row.info, describe(d))
      setText(row.room, d.on && d.s.TemSen !== undefined ? d.s.TemSen + '°' : '--')
    })
  },

  toggle(mac) {
    const d = this.pending.apply(this.list, Date.now()).find((x) => x.mac === mac)
    if (d && d.on) this.send(mac, { Pow: d.s.Pow ? 0 : 1 })
  },

  allOff() {
    for (const d of this.pending.apply(this.list, Date.now())) {
      if (d.on && d.s.Pow) this.send(d.mac, { Pow: 0 })
    }
  },

  send(mac, values) {
    this.pending.set(mac, values, Date.now())
    this.draw()
    ask(this.page, { method: 'klima.set', who: WHO, host: this.host, mac, values }).then((r) => {
      if (this.closed || !r.error) return
      this.pending.drop(mac)
      this.offline(r)
    })
  },

  close() {
    this.closed = true
    clearInterval(this.timer)
    if (this.signal) this.signal.stop()
    bye(this.page, WHO)
  },
}

Page(
  BasePage({
    build() {
      try {
        home.open(this)
      } catch (e) {
        showError(e)
      }
    },
    onResume() {
      if (home.signal) home.resume()
    },
    onPause() {
      home.pause()
    },
    onDestroy() {
      home.close()
    },
  })
)
