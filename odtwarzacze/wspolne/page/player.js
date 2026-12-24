import { back, push } from '@zos/router'
import { CONFIG } from '../lib/config.js'
import { engine } from '../lib/connect.js'
import { readJson, removeFile, writeJson } from '../lib/disk.js'
import { chapterAt, chapters, clock, total } from '../lib/library.js'
import { shared } from '../lib/shared.js'
import { C, arc, box, capsule, image, keepAwake, setArc, setSrc, setText, setVisible, showError, text, touch } from '../lib/watch.js'

const books = CONFIG.kind === 'books'
const SLEEP = [0, 15, 30, 45, 60]
const SAVE_MS = 10000
const RING = [6, 10]
const HINT_MS = 2000

const screen = {
  open() {
    this.closed = false
    this.portion = -1
    this.savedAt = Date.now()
    this.hintUntil = 0
    keepAwake()
    box(0, 0, 480, 480, 0, C.bg)
    arc(...RING, 1, C.track)
    this.ring = arc(...RING, 0, CONFIG.accent)
    this.top = text(120, 40, 240, 32, 22, C.label, '')
    this.title = text(82, 74, 316, 46, 34, C.text, '')
    this.time = text(120, 122, 240, 40, 32, C.label, '', { number: true })

    this.side(88, books ? 'back15' : 'prev', () => (books ? engine().skip(-15) : engine().prev()))
    this.side(392, books ? 'fwd30' : 'next', () => (books ? engine().skip(30) : engine().next()))
    box(184, 180, 112, 112, 56, CONFIG.accent)
    this.main = image(212, 208, 56, 'big_play' + CONFIG.ink + '.png')
    touch(184, 180, 112, 112, 'c112', () => this.act(() => engine().toggle()))

    this.small(82, 'vol_minus', () => this.volume(-10))
    this.b1 = this.small(166, books ? 'sleep' : 'shuffle', () => (books ? this.sleep() : this.shuffle()))
    this.b2 = this.small(250, books ? 'list' : 'repeat', () => (books ? push({ url: 'page/chapters' }) : this.repeat()))
    this.small(334, 'vol_plus', () => this.volume(10))
    this.hint = text(130, 400, 220, 34, 22, C.label, '')

    this.remove = capsule(100, 500, 280, 66, 'Usuń z zegarka', C.circle, 0x242426, () => this.askRemove())
    this.sure = capsule(100, 500, 280, 66, 'Na pewno usunąć?', 0xb3261e, 0x7f1a15, () => this.doRemove())
    setVisible(this.sure, false)
    box(0, 566, 480, 80, 0, C.bg)
    this.resume()
  },

  side(cx, icon, onClick) {
    box(cx - 40, 196, 80, 80, 40, C.circle)
    image(cx - 20, 216, 40, icon + '.png')
    touch(cx - 40, 196, 80, 80, 'c80', () => this.act(onClick))
  },

  small(x, icon, onClick) {
    const r = { x, back: box(x, 322, 64, 64, 32, C.row), icon: image(x + 12, 334, 40, icon + '.png'), name: icon }
    touch(x, 322, 64, 64, 'c64', () => this.act(onClick))
    return r
  },

  act(what) {
    if (!engine()) return
    what()
    this.tick()
  },

  resume() {
    if (this.closed) return
    clearInterval(this.timer)
    this.timer = setInterval(() => this.tick(), 500)
    this.tick()
  },

  pause() {
    clearInterval(this.timer)
    if (engine()) engine().save()
  },

  say(value) {
    this.hintUntil = Date.now() + HINT_MS
    setText(this.hint, value)
  },

  volume(by) {
    const v = engine().volume(by)
    this.say(v < 0 ? 'Zmień na zegarku' : 'Głośność ' + v)
  },

  shuffle() {
    const on = !engine().state().shuffle
    engine().setShuffle(on)
    this.say(on ? 'Losowo' : 'Po kolei')
  },

  repeat() {
    engine().nextRepeat()
    const r = engine().state().repeat
    this.say(r === 'all' ? 'W kółko wszystko' : r === 'one' ? 'W kółko ta jedna' : 'Bez powtarzania')
  },

  sleep() {
    const now = engine().state().sleep
    let i = 0
    while (i < SLEEP.length && SLEEP[i] <= now) i++
    const next = i < SLEEP.length ? SLEEP[i] : 0
    engine().setSleep(next)
    this.say(next ? 'Wyłączy za ' + next + ' min' : 'Bez wyłącznika')
  },

  askRemove() {
    setVisible(this.remove, false)
    setVisible(this.sure, true)
    this.sureUntil = Date.now() + 4000
  },

  doRemove() {
    const e = engine()
    const x = e && e.state().item
    if (!x) return
    e.remove(x.id)
    const list = readJson('lib', [])
    const own = list.find((y) => y.id === x.id) || x
    own.parts.forEach((p) => removeFile(p.f))
    writeJson('lib', list.filter((y) => y.id !== x.id))
    shared().version = (shared().version || 0) + 1
    back()
  },

  tick() {
    if (this.closed) return
    const e = engine()
    const s = e && e.state()
    if (this.sureUntil && Date.now() > this.sureUntil) {
      this.sureUntil = 0
      setVisible(this.sure, false)
      setVisible(this.remove, true)
    }
    if (!s || !s.item) {
      setText(this.title, 'Nic nie gra')
      setText(this.time, '')
      return
    }
    const x = s.item
    const all = total(x)
    setText(this.title, x.t)
    setText(this.time, all ? clock(s.sec) + ' / ' + clock(all) : clock(s.sec))
    const portion = all ? s.sec / all : 0
    // łuk rysujemy tylko wtedy, gdy widać różnicę
    if (Math.abs(portion - this.portion) > 0.002) {
      this.portion = portion
      setArc(this.ring, ...RING, portion, CONFIG.accent)
    }
    if (books) {
      const list = chapters(x)
      setText(this.top, chapterAt(list, s.part) + 1 + ' z ' + list.length)
      this.lamp(this.b1, 'sleep', !!s.sleep)
    } else {
      setText(this.top, x.a)
      this.lamp(this.b1, 'shuffle', s.shuffle)
      this.lamp(this.b2, s.repeat === 'one' ? 'repeat_one' : 'repeat', s.repeat !== 'off')
    }
    const icon = (s.playing ? 'big_pause' : 'big_play') + CONFIG.ink + '.png'
    if (this.icon !== icon) setSrc(this.main, (this.icon = icon))
    if (Date.now() > this.hintUntil) {
      setText(
        this.hint,
        s.error ? s.error : s.opening ? 'Wczytuję…' : s.sleep ? 'Wyłączy za ' + s.sleep + ' min' : shared().local ? 'Zostań w apce' : ''
      )
    }
    if (s.playing && Date.now() - this.savedAt > SAVE_MS) {
      this.savedAt = Date.now()
      e.save()
    }
  },

  // włączona funkcja ma ikonę w kolorze apki
  lamp(b, name, on) {
    const src = name + (on ? '_on' : '') + '.png'
    if (b.src !== src) setSrc(b.icon, (b.src = src))
  },

  close() {
    this.closed = true
    this.icon = ''
    clearInterval(this.timer)
    const e = engine()
    if (!e) return
    e.save()
  },
}

Page({
  build() {
    try {
      screen.open()
    } catch (e) {
      showError(e)
    }
  },
  onResume() {
    if (screen.title) screen.resume()
  },
  onPause() {
    screen.pause()
  },
  onDestroy() {
    screen.close()
  },
})
