import * as hmUI from '@zos/ui'
import { getDiskInfo } from '@zos/device'
import { push } from '@zos/router'
import { CONFIG } from '../lib/config.js'
import { connect, engine } from '../lib/connect.js'
import { readJson } from '../lib/disk.js'
import { expected, long, savedAt, size, total } from '../lib/library.js'
import { hue, plural } from '../lib/look.js'
import { shared } from '../lib/shared.js'
import { C, box, capsule, image, keepAwake, setText, showError, text, touch } from '../lib/watch.js'

const books = CONFIG.kind === 'books'
const STEP = 106
const PER_PAGE = 20

const home = {
  open() {
    this.closed = false
    this.widgets = []
    this.from = 0
    this.version = -1
    this.free = ''
    keepAwake()
    box(0, 0, 480, 480, 0, C.bg)
    image(218, 22, 44, 'logo.png')
    text(100, 68, 280, 42, 32, C.text, CONFIG.name)
    this.status = text(70, 108, 340, 32, 22, C.label, '')
    try {
      getDiskInfo((d) => {
        if (d && d.free) this.free = ', wolne ' + size(d.free)
        if (!this.closed) this.tick()
      })
    } catch (e) {
      // bez informacji o miejscu też działa
    }
    this.resume()
  },

  resume() {
    if (this.closed) return
    clearInterval(this.timer)
    this.timer = setInterval(() => this.tick(), 700)
    this.version = -1
    this.tick()
  },

  pause() {
    clearInterval(this.timer)
  },

  tick() {
    const g = shared()
    const now = engine() ? engine().state() : null
    const playing = now && now.item ? now.item.id + now.playing : ''
    if (this.version !== (g.version || 0) || this.playing !== playing) {
      this.version = g.version || 0
      this.playing = playing
      this.list = readJson('lib', [])
      if (engine()) engine().refresh(this.list)
      this.draw(now)
    }
    const t = g.transfer
    if (t && Date.now() - t.at < 60000) {
      keepAwake(120000)
      setText(this.status, 'Odbieram ' + t.pct + '%: ' + t.t)
    } else {
      const n = this.list.length
      const count = books ? plural(n, 'książka', 'książki', 'książek') : plural(n, 'piosenka', 'piosenki', 'piosenek')
      setText(this.status, n ? count + this.free : '')
    }
  },

  add(w) {
    this.widgets.push(w)
    return w
  },

  draw(now) {
    this.widgets.forEach((w) => hmUI.deleteWidget(w))
    this.widgets = []
    if (!this.list.length) {
      this.add(
        text(56, 150, 368, 150, 26, C.text,
          'Otwórz w telefonie Zepp, wejdź w ustawienia apki ' + CONFIG.name + ' i wybierz plik MP3.', { wrap: true })
      )
      this.add(text(80, 304, 320, 80, 22, C.label, 'Zostaw zegarek obok telefonu z otwartą apką.', { wrap: true }))
      return
    }
    let y = 152
    if (now && now.item) {
      this.row(y, now.item, now.playing ? 'Teraz gra' : 'Wstrzymane', CONFIG.accent, 'play' + CONFIG.ink, () =>
        push({ url: 'page/player' })
      )
      y += STEP + 8
    }
    if (!books && this.list.length > 1) {
      this.add(
        capsule(110, y, 260, 64, 'Losowo', CONFIG.accent, CONFIG.accentPress, () =>
          this.play(Math.floor(Math.random() * this.list.length), true)
        )
      )
      y += 82
    }
    this.list = books ? this.list : this.list.slice().sort((a, b) => (a.a + a.t < b.a + b.t ? -1 : 1))
    if (this.from >= this.list.length) this.from = 0
    this.list.slice(this.from, this.from + PER_PAGE).forEach((x, i) => {
      this.row(y, x, this.info(x), hue(x.id), books ? 'book' : 'disc', () => this.play(this.from + i))
      y += STEP
    })
    if (this.list.length > PER_PAGE) {
      const left = this.list.length - this.from - PER_PAGE
      this.add(
        capsule(110, y + 6, 260, 64, left > 0 ? 'Dalej, jeszcze ' + left : 'Od początku', C.circle, 0x242426, () => {
          this.from = left > 0 ? this.from + PER_PAGE : 0
          this.draw(engine() ? engine().state() : null)
        })
      )
      y += 84
    }
    this.add(text(80, y + 4, 320, 60, 22, C.label, 'Nowe pliki dodasz w telefonie, w Zepp.', { wrap: true }))
    this.add(box(0, y + 70, 480, 70, 0, C.bg))
  },

  info(x) {
    const all = expected(x)
    if (books && x.parts.length < all) return 'Wgrane ' + Math.floor((x.parts.length / all) * 100) + '%'
    if (!books) return x.a || long(total(x))
    const at = engine() ? engine().position(x) : savedAt(readJson('pos', {}), x)
    if (at < 0) return 'Przesłuchana'
    return at ? 'Zostało ' + long(total(x) - at) : long(total(x))
  },

  row(y, x, info, color, icon, onClick) {
    this.add(box(36, y, 408, 96, 48, C.row))
    this.add(box(50, y + 14, 68, 68, 34, color))
    this.add(image(64, y + 28, 40, icon + '.png'))
    this.add(text(134, y + 12, 284, 40, 28, C.text, x.t, { align: 'LEFT' }))
    this.add(text(134, y + 50, 274, 32, 22, C.label, info, { align: 'LEFT' }))
    this.add(touch(36, y, 408, 96, 'row', onClick))
  },

  play(index, shuffle) {
    if (this.busy) return
    this.busy = true
    const list = this.list
    setText(this.status, 'Włączam…')
    connect((e) => {
      this.busy = false
      if (this.closed) return
      const s = e.state()
      if (!s.item || s.item.id !== list[index].id || shuffle || s.error) e.play(list, index, books ? {} : { shuffle: !!shuffle })
      else if (!s.playing) e.toggle()
      push({ url: 'page/player' })
    })
  },

  close() {
    this.closed = true
    clearInterval(this.timer)
  },
}

Page({
  build() {
    try {
      home.open()
    } catch (e) {
      showError(e)
    }
  },
  onResume() {
    if (home.status) home.resume()
  },
  onPause() {
    home.pause()
  },
  onDestroy() {
    home.close()
  },
})
