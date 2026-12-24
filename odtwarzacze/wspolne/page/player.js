import { back, push } from '@zos/router'
import { CONFIG } from '../lib/config.js'
import { engine } from '../lib/connect.js'
import { readJson, removeFile, writeJson } from '../lib/disk.js'
import { covers, removeCover, tell } from '../lib/inbox.js'
import { chapterAt, chapters, clock, total } from '../lib/library.js'
import { coverOf, tintOf } from '../lib/look.js'
import { shared } from '../lib/shared.js'
import { C, arc, box, boxOf, capsule, image, keepAwake, setArc, setMore, setSrc, setText, setVisible, showError, text, touch } from '../lib/watch.js'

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
    // tło w odcieniu okładki, jak w apce na telefonie
    this.back = box(0, 0, 480, 646, 0, C.bg)
    arc(...RING, 1, C.track)
    this.ring = arc(...RING, 0, CONFIG.accent)
    this.cover = image(172, 32, 136, 'cover0b.png')
    this.title = text(60, 172, 360, 42, 30, C.text, '')
    this.line = text(70, 212, 340, 32, 23, C.label, '')

    if (books) {
      this.side(72, 'back60', () => engine().skip(-60), 64)
      this.side(146, 'back10', () => engine().skip(-10), 64)
      this.side(334, 'fwd10', () => engine().skip(10), 64)
      this.side(408, 'fwd60', () => engine().skip(60), 64)
    } else {
      this.side(112, 'prev', () => engine().prev(), 80)
      this.side(368, 'next', () => engine().next(), 80)
    }
    image(192, 252, 96, 'play_back.png')
    this.main = image(192, 252, 96, 'big_play.png')
    touch(192, 252, 96, 96, 'c96', () => this.act(() => engine().toggle()))

    this.small(102, 'vol_minus', () => this.volume(-10))
    this.b1 = this.small(174, books ? 'sleep' : 'shuffle', () => (books ? this.sleep() : this.shuffle()))
    this.b2 = this.small(246, books ? 'list' : 'repeat', () => (books ? push({ url: 'page/chapters' }) : this.repeat()))
    this.small(318, 'vol_plus', () => this.volume(10))
    this.foot = text(160, 416, 160, 30, 22, C.label, '')

    this.remove = capsule(100, 500, 280, 66, 'Usuń z zegarka', C.circle, 0x242426, () => this.askRemove())
    this.sure = capsule(80, 500, 320, 66, 'Na pewno usunąć?', 0xb3261e, 0x7f1a15, () => this.doRemove())
    setVisible(this.sure, false)
    this.resume()
  },

  side(cx, icon, onClick, size) {
    image(cx - size / 2, 300 - size / 2, size, icon + '.png')
    touch(cx - size / 2, 300 - size / 2, size, size, 'c' + size, () => {
      this.hintUntil = 0 // po skoku ma być widać czas
      this.act(onClick)
    })
  },

  small(x, icon, onClick) {
    const r = { icon: image(x + 12, 364, 36, icon + '.png') }
    touch(x, 352, 60, 60, 'c60', () => this.act(onClick))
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
    setText(this.line, value)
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
    removeCover(x.id)
    tell()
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
      setText(this.line, '')
      setText(this.foot, '')
      return
    }
    const x = s.item
    const all = total(x)
    this.paint(x.id)
    setText(this.title, x.t)
    const time = all ? clock(s.sec) + ' / ' + clock(all) : clock(s.sec)
    const portion = all ? s.sec / all : 0
    // łuk rysujemy tylko wtedy, gdy widać różnicę
    if (Math.abs(portion - this.portion) > 0.002) {
      this.portion = portion
      setArc(this.ring, ...RING, portion, CONFIG.accent)
    }
    if (books) {
      const list = chapters(x)
      setText(this.foot, s.sleep ? 'Sen za ' + s.sleep + ' min' : chapterAt(list, s.part) + 1 + ' z ' + list.length)
      this.lamp(this.b1, 'sleep', !!s.sleep)
    } else {
      setText(this.foot, all ? clock(s.sec) + ' / ' + clock(all) : clock(s.sec))
      this.lamp(this.b1, 'shuffle', s.shuffle)
      this.lamp(this.b2, s.repeat === 'one' ? 'repeat_one' : 'repeat', s.repeat !== 'off')
    }
    const icon = (s.playing ? 'big_pause' : 'big_play') + '.png'
    if (this.icon !== icon) setSrc(this.main, (this.icon = icon))
    if (Date.now() > this.hintUntil) {
      setText(
        this.line,
        s.error ? s.error : s.opening ? 'Wczytuję…' : shared().local ? 'Zostań w apce' : books ? time + '  •  ' + Math.floor(portion * 100) + '%' : x.a
      )
    }
    if (s.playing && Date.now() - this.savedAt > SAVE_MS) {
      this.savedAt = Date.now()
      e.save()
    }
  },

  // okładka i kolor tła, tylko gdy się zmieniły
  paint(id) {
    const mark = id + (shared().version || 0)
    if (this.painted === mark) return
    this.painted = mark
    const all = covers()
    const color = tintOf(all, id)
    setMore(this.back, { ...boxOf(0, 0, 480, 646, 0), color })
    setSrc(this.cover, coverOf(all, id, 'b'))
  },

  // włączona funkcja ma ikonę w kolorze apki
  lamp(b, name, on) {
    const src = name + (on ? '_on' : '') + '.png'
    if (b.src !== src) setSrc(b.icon, (b.src = src))
  },

  close() {
    this.closed = true
    this.icon = this.painted = ''
    if (this.b1) this.b1.src = this.b2.src = ''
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
