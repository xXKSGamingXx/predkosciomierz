import { push } from '@zos/router'
import { CONFIG } from '../lib/config.js'
import { covers, oldFiles, removeOld, want } from '../lib/covers.js'
import { errorText } from '../lib/look.js'
import { ask, now } from '../lib/remote.js'
import { STEP, layer } from '../lib/rows.js'
import { shared } from '../lib/shared.js'
import { C, box, capsule, image, keepAwake, setText, showError, text } from '../lib/watch.js'

const books = CONFIG.kind === 'books'
const STATE_MS = 5000

// powitanie jak w apce na telefonie
function heading() {
  if (books) return 'Biblioteka'
  const h = new Date().getHours()
  return h < 5 || h >= 22 ? 'Nocne granie' : h < 12 ? 'Dzień dobry' : h < 18 ? 'Miłego popołudnia' : 'Dobry wieczór'
}

const createHome = () => ({
  open() {
    this.layer = layer()
    keepAwake()
    box(0, 0, 480, 480, 0, C.bg)
    image(218, 22, 44, 'logo.png')
    text(80, 66, 320, 44, 34, C.text, heading())
    this.status = text(70, 108, 340, 32, 22, C.label, '')
    this.old = oldFiles()
    this.resume()
  },

  resume() {
    if (this.closed) return
    clearInterval(this.timer)
    this.timer = setInterval(() => this.tick(), 700)
    this.load()
  },

  pause() {
    clearInterval(this.timer)
  },

  load() {
    if (this.loading) return
    this.loading = true
    // to, co już wiemy, zostaje na ekranie
    if (!this.home) this.home = shared().home || null
    if (this.home) this.draw()
    else setText(this.status, 'Łączę z telefonem…')
    ask({ do: 'start' }).then((r) => {
      this.loading = false
      this.asked = Date.now()
      if (this.closed) return
      if (r.e) {
        this.home = shared().home = null
        this.fail(r.e)
        return
      }
      this.home = shared().home = r
      this.draw()
    })
  },

  tick() {
    const g = shared()
    if (this.version !== g.version) {
      this.version = g.version
      this.layer.paint(covers())
    }
    if (!this.home || this.loading || this.busy || Date.now() - this.asked < STATE_MS) return
    this.asked = Date.now()
    ask({ do: 'stan' }).then((r) => {
      if (!this.closed && !this.busy && !r.e && this.mark !== this.markOf()) this.draw()
    })
  },

  markOf() {
    const s = now()
    return s && !s.pusto ? s.t + s.b + s.k + s.p : ''
  },

  fail(e) {
    this.layer.clear()
    this.mark = ''
    setText(this.status, '')
    this.layer.add(text(60, 150, 360, 120, 27, C.text, errorText(e), { wrap: true }))
    this.layer.add(capsule(120, 290, 240, 68, 'Ponów', CONFIG.accent, CONFIG.accentPress, () => this.load(), CONFIG.ink))
    this.bottom(this.forOld(390))
  },

  draw() {
    const l = this.layer
    const all = covers()
    const s = now()
    l.clear()
    setText(this.status, 'Z telefonu')
    this.mark = this.markOf()
    let y = 152
    if (this.mark) {
      const x = books && s.b ? { t: s.b, a: s.t, k: s.k } : s
      l.row(y, x, s.p ? 'Teraz gra' : 'Wstrzymane', all, () => push({ url: 'page/player' }), true)
      y += STEP + 6
    }
    const first = this.home.first
    if (first) {
      l.add(text(54, y, 372, 44, 24, C.label, first.t, { align: 'LEFT' }))
      y = l.items(y + 48, first.items, all, (x) => this.play(first.id, x), (x) => this.enter(x))
      if (first.n > first.items.length) {
        l.add(capsule(120, y + 2, 240, 60, 'Wszystkie', C.circle, 0x242426, () => this.enter(first)))
        y += 78
      }
      y += 8
    }
    // dział pokazany wyżej już się nie powtarza
    y = l.items(y, this.home.items.filter((x) => !first || x.id !== first.id), all, (x) => this.play(this.home.w, x), (x) => this.enter(x))
    if (!this.home.items.length) {
      l.add(text(70, y, 340, 90, 25, C.label, 'Biblioteka w telefonie jest pusta.', { wrap: true }))
      y += 100
    }
    this.bottom(this.forOld(y + 6))
    want(l.keys())
  },

  bottom(y) {
    this.layer.add(box(0, y, 480, 84, 0, C.bg))
  },

  // nagrania z wersji 1 zajmują miejsce, kasuje je dopiero użytkownik
  forOld(y) {
    if (!this.old) return y
    const sure = this.old === -1
    this.layer.add(
      capsule(70, y, 340, 66, sure ? 'Na pewno usunąć?' : 'Usuń stare nagrania', sure ? 0xb3261e : C.circle, sure ? 0x7f1a15 : 0x242426, () => {
        if (sure) removeOld()
        this.old = sure ? 0 : -1
        if (this.home) this.draw()
        else this.load()
      })
    )
    return y + 80
  },

  enter(x) {
    push({ url: 'page/list', params: JSON.stringify({ id: x.id, t: x.t }) })
  },

  play(from, x) {
    if (this.busy) return
    this.busy = true
    setText(this.status, 'Włączam…')
    ask({ do: 'otworz', w: from, id: x.id }).then((r) => {
      this.busy = false
      if (this.closed) return
      if (r.e) this.fail(r.e)
      else push({ url: 'page/player' })
    })
  },

  close() {
    this.closed = true
    clearInterval(this.timer)
  },
})

Page({
  build() {
    try {
      this.view = createHome()
      this.view.open()
    } catch (e) {
      showError(e)
    }
  },
  onResume() {
    if (this.view && this.view.status) this.view.resume()
  },
  onPause() {
    if (this.view) this.view.pause()
  },
  onDestroy() {
    if (this.view) this.view.close()
  },
})
