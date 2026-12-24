import { push } from '@zos/router'
import { CONFIG } from '../lib/config.js'
import { covers, want } from '../lib/covers.js'
import { errorText } from '../lib/look.js'
import { ask } from '../lib/remote.js'
import { PER_PAGE, layer } from '../lib/rows.js'
import { shared } from '../lib/shared.js'
import { C, box, capsule, keepAwake, setText, showError, text } from '../lib/watch.js'

const books = CONFIG.kind === 'books'

const createList = (folder) => ({
  open() {
    this.layer = layer()
    this.from = 0
    keepAwake()
    box(0, 0, 480, 480, 0, C.bg)
    const title = folder.t || CONFIG.name
    text(90, 34, 300, 46, title.length > 13 ? 26 : 32, C.text, title)
    this.status = text(90, 78, 300, 32, 22, C.label, '')
    this.resume()
    this.load(0)
  },

  resume() {
    if (this.closed) return
    clearInterval(this.timer)
    this.timer = setInterval(() => {
      if (this.version === shared().version) return
      this.version = shared().version
      this.layer.paint(covers())
    }, 700)
  },

  pause() {
    clearInterval(this.timer)
  },

  load(from) {
    if (this.busy) return
    this.busy = true
    setText(this.status, 'Wczytuję…')
    ask({ do: 'lista', id: folder.id, od: from }).then((r) => {
      this.busy = false
      if (this.closed) return
      this.from = from
      if (r.e) this.fail(r.e, () => this.load(from))
      else this.draw(r)
    })
  },

  fail(e, again) {
    this.layer.clear()
    setText(this.status, '')
    this.layer.add(text(60, 140, 360, 120, 27, C.text, errorText(e), { wrap: true }))
    this.layer.add(capsule(120, 280, 240, 68, 'Ponów', CONFIG.accent, CONFIG.accentPress, again, CONFIG.ink))
  },

  draw(r) {
    const l = this.layer
    l.clear()
    const to = this.from + r.items.length
    setText(this.status, r.n > PER_PAGE ? this.from + 1 + ' do ' + to + ' z ' + r.n : '')
    let y = 124
    if (!r.items.length) l.add(text(70, 170, 340, 90, 26, C.label, 'Tu jeszcze nic nie ma.', { wrap: true }))
    const more = (label, from) => {
      l.add(capsule(110, y, 260, 64, label, C.circle, 0x242426, () => this.load(from)))
      y += 80
    }
    if (this.from) more('Wcześniejsze', Math.max(0, this.from - PER_PAGE))
    else if (!books && r.items.filter((x) => x.g).length > 1) {
      l.mix(y, () => this.play({ id: '' }, true))
      y += 100
    }
    y = l.items(y, r.items, covers(), (x) => this.play(x), (x) => push({ url: 'page/list', params: JSON.stringify({ id: x.id, t: x.t }) }))
    if (to < r.n) more('Dalej, jeszcze ' + (r.n - to), to)
    l.add(box(0, y, 480, 90, 0, C.bg))
    want(l.keys())
  },

  play(x, mix) {
    if (this.busy) return
    this.busy = true
    setText(this.status, 'Włączam…')
    ask({ do: 'otworz', w: folder.id, id: x.id, ...(mix ? { losowo: true } : {}) }).then((r) => {
      this.busy = false
      if (this.closed) return
      setText(this.status, '')
      if (r.e) this.fail(r.e, () => this.load(this.from))
      else push({ url: 'page/player' })
    })
  },

  close() {
    this.closed = true
    clearInterval(this.timer)
  },
})

Page({
  onInit(params) {
    try {
      this.folder = JSON.parse(params)
    } catch (e) {
      this.folder = { id: '', t: '' }
    }
  },
  build() {
    try {
      this.view = createList(this.folder || { id: '', t: '' })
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
