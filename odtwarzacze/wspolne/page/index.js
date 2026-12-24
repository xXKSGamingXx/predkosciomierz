import * as hmUI from '@zos/ui'
import { getDiskInfo } from '@zos/device'
import { push } from '@zos/router'
import { CONFIG } from '../lib/config.js'
import { connect, engine } from '../lib/connect.js'
import { readJson } from '../lib/disk.js'
import { covers, tell } from '../lib/inbox.js'
import { expected, long, savedAt, size, total } from '../lib/library.js'
import { coverOf, plural } from '../lib/look.js'
import { shared } from '../lib/shared.js'
import { C, box, boxOf, capsule, image, keepAwake, setText, showError, text, touch } from '../lib/watch.js'

const books = CONFIG.kind === 'books'
const STEP = 118
const PER_PAGE = 20

// powitanie jak w apce na telefonie
function heading() {
  if (books) return 'Biblioteka'
  const h = new Date().getHours()
  return h < 5 || h >= 22 ? 'Nocne granie' : h < 12 ? 'Dzień dobry' : h < 18 ? 'Miłego popołudnia' : 'Dobry wieczór'
}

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
    text(80, 66, 320, 44, 34, C.text, heading())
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
    tell()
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
      this.covers = covers()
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
      this.row(y, now.item, now.playing ? 'Teraz gra' : 'Wstrzymane', () => push({ url: 'page/player' }), true)
      y += STEP + 6
    }
    if (!books && this.list.length > 1) {
      this.add(
        hmUI.createWidget(hmUI.widget.IMG, { ...boxOf(36, y, 408, 84, 0), src: 'mix.png' })
      )
      this.add(text(138, y, 240, 84, 32, C.text, 'Losowo', { align: 'LEFT' }))
      this.add(touch(36, y, 408, 84, 'mix', () => this.play(Math.floor(Math.random() * this.list.length), true)))
      y += 100
    }
    this.list = books ? this.list : this.list.slice().sort((a, b) => (a.a + a.t < b.a + b.t ? -1 : 1))
    if (this.from >= this.list.length) this.from = 0
    this.list.slice(this.from, this.from + PER_PAGE).forEach((x, i) => {
      if (now && now.item && now.item.id === x.id) return // jest już na górze
      this.row(y, x, this.info(x), () => this.play(this.from + i))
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
    const at = this.at(x)
    if (at < 0) return 'Przesłuchana'
    return at ? 'Zostało ' + long(total(x) - at) : long(total(x))
  },

  row(y, x, info, onClick, active) {
    this.add(box(36, y, 408, 108, 24, active ? C.active : C.row))
    this.add(image(46, y + 10, 88, coverOf(this.covers, x.id, 's')))
    // książka zaczęta ma pasek postępu, jak na półce w telefonie
    const at = books ? this.at(x) : 0
    const all = total(x)
    const up = at > 0 && all ? 8 : 0
    this.add(text(150, y + 18 - up, 280, 40, 27, C.text, x.t, { align: 'LEFT' }))
    this.add(text(150, y + 56 - up, active ? 240 : 276, 32, 22, active ? CONFIG.accentText : C.label, info, { align: 'LEFT' }))
    if (active) this.add(image(398, y + 56 - up, 32, 'eq.png'))
    if (up) {
      this.add(box(150, y + 88, 272, 6, 3, C.track))
      this.add(box(150, y + 88, Math.max(6, Math.round((272 * at) / all)), 6, 3, CONFIG.accent))
    }
    this.add(touch(36, y, 408, 108, 'row', onClick))
  },

  at(x) {
    return engine() ? engine().position(x) : savedAt(readJson('pos', {}), x)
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
