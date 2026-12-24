import { clean, cinema, copy, files, sending, system, BIG, SMALL } from '../lib/steps.js'
import { load, save } from '../lib/disk.js'
import { C, box, button, clear, image, keepAwake, ring, setText, text } from '../lib/watch.js'

const STEPS = [
  { key: 's10', name: 'Mały obraz, wolno', run: () => system(SMALL, 10) },
  { key: 's15', name: 'Mały obraz, szybciej', run: () => system(SMALL, 15) },
  { key: 's25', name: 'Mały obraz, szybko', run: () => system(SMALL, 25) },
  { key: 'big', name: 'Duży obraz', run: () => system(BIG, 15, 2) },
  { key: 'app', name: 'Obrazki z apki', run: () => files('m/m_', SMALL) },
  { key: 'copy', name: 'Zapis w pamięci', run: copy, plain: true },
  { key: 'mem', name: 'Obrazki z pamięci', run: () => files('data://k', SMALL), needs: 'copy' },
  { key: 'send', name: 'Wysyłanie z telefonu', run: sending, plain: true },
  { key: 'film', name: 'Film z dźwiękiem', run: (s, r) => cinema(r.mem ? 'data://k' : 'm/m_') },
]

let r = {}
let closed = false

function start() {
  clear()
  r = load('wynik.json') || {}
  box(0, 0, 480, 480, 0, C.bg)
  image(190, 44, 100, 'logo.png')
  text(80, 154, 320, 48, 36, C.text, 'Test wideo')
  const broken = r.krok ? 'Ostatnio stanął na: ' + r.krok : 'Trwa 1 do 4 minut. Trzymaj telefon obok i patrz na obraz.'
  text(72, 204, 336, 72, 24, r.krok ? C.warn : C.label, broken, { wrap: true })
  button(120, 292, 240, 74, 'Start', run)
  if (r.film) button(150, 380, 180, 56, 'Wynik', results, false)
}

function screen(i) {
  clear()
  const step = STEPS[i]
  box(0, 0, 480, 480, 0, C.bg)
  ring(1)
  ring((i + 0.5) / STEPS.length)
  text(110, 32, 260, 30, 22, C.label, i + 1 + ' z ' + STEPS.length, { number: true })
  text(50, step.plain ? 170 : 60, 380, 40, step.plain ? 32 : 26, C.text, step.name)
  return step.plain ? text(80, 218, 320, 56, 40, C.accent, '...') : null
}

function run() {
  r = {}
  let chain = Promise.resolve()
  STEPS.forEach((step, i) => {
    chain = chain.then(() => {
      if (closed) return
      // gdyby zegarek się zawiesił, po powrocie widać, na czym
      save('wynik.json', { ...r, krok: step.name })
      const status = screen(i)
      if (step.needs && !r[step.needs]) return
      return Promise.resolve()
        .then(() => step.run(status, r))
        .then(
          (v) => {
            r[step.key] = v
          },
          (e) => {
            r.blad = (r.blad ? r.blad + ', ' : '') + step.key + ': ' + String((e && e.message) || e).slice(0, 40)
          }
        )
    })
  })
  chain.then(() => {
    if (closed) return
    clean()
    if (!r.film) return finish()
    ask('Jak wyglądał ostatni film?', ['Płynnie', 'Trochę cięło', 'Źle'], (a) => {
      r.obraz = a
      ask('A dźwięk?', ['Równo z obrazem', 'Nie pasował', 'Nie było'], (b) => {
        r.dzwiek = b
        finish()
      })
    })
  })
}

function ask(question, answers, onAnswer) {
  clear()
  box(0, 0, 480, 480, 0, C.bg)
  text(70, 52, 340, 76, 30, C.text, question, { wrap: true })
  answers.forEach((a, i) => button(90, 144 + i * 86, 300, 72, a, () => onAnswer(a), false))
}

function finish() {
  save('wynik.json', r)
  results()
}

const fps = (v) => (v ? String(v).replace('.', ',') : 'nie działa')

function results() {
  clear()
  box(0, 0, 480, 480, 0, C.bg)
  text(120, 28, 240, 40, 30, C.text, 'Wynik')
  const send = r.send || { e: 'brak' }
  const rows = [
    ['Mały obraz', r.s10 || r.s15 || r.s25 ? [r.s10, r.s15, r.s25].map((v) => (v ? fps(v) : '?')).join(' / ') : 'nie działa'],
    ['Duży obraz', fps(r.big)],
    ['Z apki', fps(r.app)],
    ['Z pamięci', fps(r.mem)],
    ['Zapis', r.copy ? r.copy + ' KB/s' : 'nie działa'],
    ['Wysyłanie', send.v ? send.v + ' KB/s' : send.e],
    ['Film', r.film ? r.film.seen + ' z ' + r.film.all : 'nie działa'],
    ['Obraz', r.obraz || 'brak'],
    ['Dźwięk', r.film && !r.film.sound ? 'nie ruszył' : r.dzwiek || 'brak'],
  ]
  rows.forEach(([name, value], i) => {
    const y = 74 + i * 34
    const side = 74
    text(side, y, 150, 34, 23, C.label, name, { align: 'LEFT' })
    text(480 - side - 236, y, 236, 34, 23, C.text, value, { align: 'RIGHT' })
  })
  if (r.blad) text(100, 382, 280, 24, 17, C.warn, r.blad)
  button(160, 410, 160, 50, 'Od nowa', start, false)
}

Page({
  build() {
    try {
      closed = false
      keepAwake()
      start()
    } catch (e) {
      text(70, 120, 340, 240, 24, C.warn, 'BŁĄD: ' + ((e && e.message) || e), { wrap: true })
    }
  },
  onDestroy() {
    closed = true
    clean()
  },
})
