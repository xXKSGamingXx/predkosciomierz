import { fromBase64, toBase64 } from './base64.js'

// Wspólne kroki części działającej w Zepp na telefonie: pytanie do Pilota i wysłanie pliku.
// Zepp może zamknąć tę część zaraz po odpowiedzi, więc nic nie dzieje się tu samo:
// każdy krok należy do prośby zegarka, a odpowiedź idzie dopiero, gdy krok jest skończony.
const PILOT = 'http://127.0.0.1:38222/zegarek'
const PILOT_MS = 8000
const FILE_MS = 6000
const FIRST_MS = 3500 // pierwszy plik po otwarciu apki, potem próbujemy inną drogą
const DIR = 'data://download/'
const born = Date.now()

// Gdy Android uśpi Zepp, zegary stają. Każda następna prośba odpala te, których czas minął.
const clocks = new Set()
function fire(c) {
  if (!clocks.delete(c)) return
  clearTimeout(c.id)
  c.run()
}
function later(ms, run) {
  const c = { at: Date.now() + ms, run }
  c.id = setTimeout(() => fire(c), ms)
  clocks.add(c)
  return c
}
function cancel(c) {
  clocks.delete(c)
  clearTimeout(c.id)
}
export const overdue = () => Array.from(clocks).filter((c) => Date.now() > c.at + 300).forEach(fire)

// ile sekund działa ta część i ile trwały kroki, zegarek pokazuje to, gdy coś nie gra
export const trace = (more) => ({ zepp: Math.round((Date.now() - born) / 1000), ...more })

export function pilot(app, q, ms = PILOT_MS) {
  return new Promise((resolve) => {
    const from = Date.now()
    const timer = later(ms, () => resolve({ e: 'pilot', co: 'cisza' }))
    const end = (r) => {
      cancel(timer)
      resolve({ ...r, ms_pilot: Date.now() - from })
    }
    const fail = (e) => end({ e: 'pilot', co: String((e && e.message) || e).slice(0, 40) })
    try {
      fetch({
        url: PILOT,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...q, app, klucz: settings.settingsStorage.getItem('klucz') || '' }),
      })
        .then((r) => {
          if (r.status && r.status !== 200) return end({ e: 'pilot', co: 'kod ' + r.status })
          const x = typeof r.body === 'string' ? JSON.parse(r.body) : r.body
          // stary Pilot nie zna tej apki
          end(x && x.e === 'nieznana' ? { e: 'stary' } : x || { e: 'pilot', co: 'pusto' })
        })
        .catch(fail)
    } catch (e) {
      fail(e)
    }
  })
}

// Jeden krok parowania. Właściciel porównuje kod na zegarku z kodem w Pilocie i pozwala albo nie.
export async function pair(app, nr) {
  const r = await pilot(app, nr ? { do: 'paruj', nr } : { do: 'paruj' })
  if (r.klucz) {
    settings.settingsStorage.setItem('klucz', r.klucz)
    return { e: '', para: 1 }
  }
  return r.nr ? { e: 'kod', kod: r.kod, nr: r.nr } : { e: r.e || 'blad' }
}

// Gdy pliki nie dochodzą, ostatni obrazek z paczki wraca w samej odpowiedzi.
export function lastOnly(r) {
  if (r.sz.length < 2) return { at: [0], sz: r.sz, p: r.p }
  const all = fromBase64(r.p)
  const size = r.sz[r.sz.length - 1]
  return { at: [0], sz: [size], p: toBase64(all.subarray(all.length - size)) }
}

// Wysyła paczkę plikiem i czeka, aż dojdzie. Oddaje stan i czas wysyłania.
export async function deliver(side, r, params, first) {
  const from = Date.now()
  const path = DIR + 'k' + from.toString(36) + Math.floor(Math.random() * 1296).toString(36) + '.bin'
  let plik = 'cisza'
  try {
    await fs.writeFile(path, fromBase64(r.p).buffer)
    plik = await new Promise((resolve) => {
      const task = side.sendFile(path, { ...params, w: r.w, h: r.h, sz: r.sz })
      const timer = later(first ? FIRST_MS : FILE_MS, () => {
        try {
          task.cancel()
        } catch (e) {
          // już skończone
        }
        resolve('cisza')
      })
      const change = (e) => {
        const s = (e && e.data && e.data.readyState) || task.readyState
        if (s !== 'transferred' && s !== 'error' && s !== 'canceled') return
        cancel(timer)
        resolve(s === 'transferred' ? 'ok' : s)
      }
      task.on('change', change)
      change()
    })
  } catch (e) {
    plik = String((e && e.message) || e).slice(0, 40)
  }
  Promise.resolve()
    .then(() => fs.removeFile(path))
    .catch(() => {})
  return { plik, ms_plik: Date.now() - from }
}
