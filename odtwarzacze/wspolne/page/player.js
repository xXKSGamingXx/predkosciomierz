import { push } from '@zos/router'
import { CONFIG } from '../lib/config.js'
import { covers, want } from '../lib/covers.js'
import { clock, coverOf, tintOf } from '../lib/look.js'
import { ask, now, position } from '../lib/remote.js'
import { shared } from '../lib/shared.js'
import { C, arc, box, boxOf, capsule, image, keepAwake, setArc, setMore, setSrc, setText, showError, text, touch } from '../lib/watch.js'

const books = CONFIG.kind === 'books'
const SLEEP = [0, 15, 30, 45, 60]
const RING = [6, 10]
const HINT_MS = 2000
// jak często pytamy telefon, czy coś się zmieniło
const PLAYING_MS = 4000
const PAUSED_MS = 8000
// polecenie z ekranu przy tarczy traci ważność, żeby nie wykonało się drugi raz
const FRESH_MS = 15000
const SHORT = {
  telefon: 'Otwórz w nim Zepp',
  pilot: 'Włącz Pilota w telefonie',
  brak: 'Nie ma tam ' + (books ? 'AudioPółki' : 'Muzy'),
  cisza: 'Otwórz ' + CONFIG.name.replace(/a$/, 'ę') + ' w telefonie',
}

const createPlayer = () => ({
  open() {
    this.portion = -1
    this.hintUntil = 0
    this.waiting = 0
    keepAwake(120000)
    // tło w odcieniu okładki, jak w apce na telefonie
    this.back = box(0, 0, 480, books ? 480 : 646, 0, C.bg)
    arc(...RING, 1, C.track)
    this.ring = arc(...RING, 0, CONFIG.accent)
    this.cover = image(172, 32, 136, 'cover0b.png')
    this.title = text(60, 172, 360, 42, 30, C.text, '')
    this.line = text(70, 212, 340, 32, 23, C.label, '')

    if (books) {
      this.side(72, 'back60', { do: 'skok', ms: -60000 }, 64)
      this.side(146, 'back10', { do: 'skok', ms: -10000 }, 64)
      this.side(334, 'fwd10', { do: 'skok', ms: 10000 }, 64)
      this.side(408, 'fwd60', { do: 'skok', ms: 60000 }, 64)
    } else {
      this.side(112, 'prev', { do: 'poprzedni' }, 80)
      this.side(368, 'next', { do: 'nastepny' }, 80)
    }
    image(192, 252, 96, 'play_back.png')
    this.main = image(192, 252, 96, 'big_play.png')
    touch(192, 252, 96, 96, 'c96', () => this.toggle())

    this.small(102, 'vol_minus', () => this.volume(-1))
    this.b1 = this.small(174, books ? 'sleep' : 'shuffle', () => (books ? this.sleep() : this.shuffle()))
    this.b2 = this.small(246, books ? 'list' : 'repeat', () => (books ? push({ url: 'page/queue' }) : this.repeat()))
    this.small(318, 'vol_plus', () => this.volume(1))
    this.foot = text(150, 416, 180, 30, 22, C.label, '')
    if (!books) capsule(130, 500, 220, 66, 'Kolejka', C.circle, 0x242426, () => push({ url: 'page/queue' }))
    this.resume()
  },

  side(cx, icon, q, size) {
    image(cx - size / 2, 300 - size / 2, size, icon + '.png')
    touch(cx - size / 2, 300 - size / 2, size, size, 'c' + size, () => {
      this.hintUntil = 0 // po skoku ma być widać czas
      const s = now()
      if (q.ms && s && !s.pusto) this.guess({ at: Math.max(0, position(s) + q.ms) })
      this.send(q)
    })
  },

  small(x, icon, onClick) {
    const r = { icon: image(x + 12, 364, 36, icon + '.png') }
    touch(x, 352, 60, 60, 'c60', onClick)
    return r
  },

  // Polecenia idą po kolei; odpowiedź przynosi prawdziwy stan z telefonu.
  send(q) {
    this.waiting++
    const next = () =>
      ask(q).then((r) => {
        this.waiting--
        this.asked = Date.now()
        this.error = r.e || ''
        if (!this.closed) this.show()
        return r
      })
    this.last = (this.last || Promise.resolve()).then(next, next)
    this.show()
    return this.last
  },

  // zanim telefon odpowie, pokazujemy spodziewany wynik
  guess(change) {
    const s = now()
    if (s) shared().now = { ...s, at: position(s), t0: Date.now(), ...change }
  },

  resume() {
    if (this.closed) return
    clearInterval(this.timer)
    this.timer = setInterval(() => this.tick(), 500)
    this.show()
    this.send({ do: 'stan' })
  },

  pause() {
    clearInterval(this.timer)
  },

  say(value) {
    this.hintUntil = Date.now() + HINT_MS
    setText(this.line, value)
  },

  toggle() {
    const s = now()
    if (s && !s.pusto) this.guess({ p: s.p ? 0 : 1 })
    this.send({ do: 'graj' })
  },

  volume(by) {
    this.send({ do: 'glosnosc', o: by }).then((r) => {
      if (!this.closed && !r.e) this.say('Głośność ' + Math.round((100 * r.v) / (r.vm || 1)) + '%')
    })
  },

  shuffle() {
    this.send({ do: 'losowo' }).then((r) => !this.closed && !r.e && this.say(r.s ? 'Losowo' : 'Po kolei'))
  },

  repeat() {
    this.send({ do: 'powtarzaj' }).then(
      (r) => !this.closed && !r.e && this.say(r.r === 2 ? 'W kółko wszystko' : r.r === 1 ? 'W kółko ta jedna' : 'Bez powtarzania')
    )
  },

  sleep() {
    const s = now()
    const left = (s && s.sen) || 0
    const next = SLEEP.find((m) => m > left) || 0
    this.guess({ sen: next })
    this.say(next ? 'Wyłączy za ' + next + ' min' : 'Bez wyłącznika')
    this.send({ do: 'sen', min: next })
  },

  tick() {
    if (this.closed) return
    const s = now()
    const every = s && s.p ? PLAYING_MS : PAUSED_MS
    // pod koniec utworu pytamy od razu o następny
    const ended = s && s.p && s.d && position(s) >= s.d && Date.now() - this.asked > 1000
    if (!this.waiting && (ended || Date.now() - this.asked > every)) this.send({ do: 'stan' })
    else this.show()
  },

  show() {
    const s = now()
    if (this.error && !this.waiting) {
      setText(this.title, this.error === 'telefon' ? 'Brak telefonu' : 'Brak połączenia')
      setText(this.line, SHORT[this.error] || 'Spróbuj jeszcze raz')
      setText(this.foot, '')
      return
    }
    if (!s || s.pusto) {
      setText(this.title, s ? 'Nic nie gra' : 'Łączę…')
      setText(this.line, s ? 'Wybierz coś z listy' : '')
      setText(this.foot, '')
      return
    }
    this.paint(s)
    const at = position(s)
    const portion = s.d ? at / s.d : 0
    setText(this.title, books && s.b ? s.b : s.t)
    // łuk rysujemy tylko wtedy, gdy widać różnicę
    if (Math.abs(portion - this.portion) > 0.002) {
      this.portion = portion
      setArc(this.ring, ...RING, portion, CONFIG.accent)
    }
    const time = s.d ? clock(at) + ' / ' + clock(s.d) : clock(at)
    if (books) {
      setText(this.foot, s.sen ? 'Sen za ' + s.sen + ' min' : s.n > 1 ? s.i + 1 + ' z ' + s.n : s.d ? Math.floor(portion * 100) + '%' : '')
      this.lamp(this.b1, 'sleep', !!s.sen)
    } else {
      setText(this.foot, time)
      this.lamp(this.b1, 'shuffle', !!s.s)
      this.lamp(this.b2, s.r === 1 ? 'repeat_one' : 'repeat', !!s.r)
    }
    const icon = (s.p ? 'big_pause' : 'big_play') + '.png'
    if (this.icon !== icon) setSrc(this.main, (this.icon = icon))
    if (Date.now() > this.hintUntil) setText(this.line, s.blad ? 'Telefon nie może tego zagrać' : books ? time : s.a)
  },

  // okładka i kolor tła, tylko gdy się zmieniły
  paint(s) {
    const name = books && s.b ? s.b : s.t
    const mark = s.k + name + (shared().version || 0)
    if (this.painted === mark) return
    this.painted = mark
    const all = covers()
    setMore(this.back, { ...boxOf(0, 0, 480, books ? 480 : 646, 0), color: tintOf(all, s.k, name) })
    setSrc(this.cover, coverOf(all, s.k, 'b', name))
    if (this.wanted !== s.k) want([[(this.wanted = s.k), 'b']])
  },

  // włączona funkcja ma ikonę w kolorze apki
  lamp(b, name, on) {
    const src = name + (on ? '_on' : '') + '.png'
    if (b.src !== src) setSrc(b.icon, (b.src = src))
  },

  close() {
    this.closed = true
    clearInterval(this.timer)
  },
})

Page({
  onInit(params) {
    try {
      const x = JSON.parse(params)
      if (Date.now() - x.at < FRESH_MS) this.first = x.q
    } catch (e) {
      this.first = null
    }
  },
  build() {
    try {
      this.view = createPlayer()
      this.view.open()
      if (this.first) this.view.send(this.first)
    } catch (e) {
      showError(e)
    }
  },
  onResume() {
    if (this.view && this.view.foot) this.view.resume()
  },
  onPause() {
    if (this.view) this.view.pause()
  },
  onDestroy() {
    if (this.view) this.view.close()
  },
})
