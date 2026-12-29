// Ustawienia aparatu i napisy. Czysta logika, bez zegarka.
export const START = { film: 0, przod: 0, lampa: 0, jasnosc: 0, czas: 0, siatka: 0, ostr: 1, auto: 0, czul: 1, po: 10, start: 10, seria: 1 }

// Tryby automatyczne, numery zna Pilot.
export const AUTO = ['', 'ruchfilm', 'ruchfoto', 'klask', 'coczas']
export const AUTO_NAME = ['', 'Monitoring', 'Ruch: foto', 'Klaśnięcia', 'Co czas']

const LIGHT = [0, 1, 2, -2, -1]
const TIMER = [0, 3, 10]
const AFTER = [5, 10, 30, 60]
const DELAY = [0, 10, 30]
const SERIES = [1, 3, 5, 10]
const next = (list, v) => list[(list.indexOf(v) + 1) % list.length]

export const CHANGE = {
  // zmiana trybu ręcznego kończy automatyczny
  film: (l) => ({ film: l.film ? 0 : 1, auto: 0 }),
  przod: (l) => ({ przod: l.przod ? 0 : 1 }),
  // w filmie lampa świeci albo nie, w zdjęciu może być automatyczna
  lampa: (l) => ({ lampa: l.film ? (l.lampa === 1 ? 2 : 1) : (l.lampa + 1) % 3 }),
  jasnosc: (l) => ({ jasnosc: next(LIGHT, l.jasnosc) }),
  czas: (l) => ({ czas: next(TIMER, l.czas) }),
  siatka: (l) => ({ siatka: l.siatka ? 0 : 1 }),
  ostr: (l) => ({ ostr: (l.ostr + 1) % 3 }),
  czul: (l) => ({ czul: (l.czul + 1) % 3 }),
  po: (l) => ({ po: next(AFTER, l.po) }),
  start: (l) => ({ start: next(DELAY, l.start) }),
  seria: (l) => ({ seria: next(SERIES, l.seria) }),
}
// Drugie stuknięcie w ten sam tryb go wyłącza.
AUTO.forEach((name, i) => {
  if (i) CHANGE[name] = (l) => (l.auto === i ? { auto: 0, film: 0 } : { auto: i, film: i === 1 ? 1 : 0 })
})

export const LABEL = {
  film: (l) => (l.film ? 'Film' : 'Zdjęcia'),
  przod: (l) => (l.przod ? 'Przód' : 'Tył'),
  lampa: (l) => (l.film ? (l.lampa === 1 ? 'Światło' : 'Bez światła') : ['Lampa auto', 'Lampa wł.', 'Lampa wył.'][l.lampa]),
  jasnosc: (l) => 'Jasność ' + (l.jasnosc > 0 ? '+' : l.jasnosc < 0 ? '−' : '') + Math.abs(l.jasnosc),
  czas: (l) => (l.czas ? l.czas + ' s' : 'Od razu'),
  siatka: (l) => (l.siatka ? 'Siatka wł.' : 'Siatka wył.'),
  ostr: (l) => ['Płynniej', 'Normalnie', 'Ostrzej'][l.ostr],
  czul: (l) => ['Mało czuły', 'Czułość śr.', 'Czulszy'][l.czul],
  // ten sam czas znaczy co innego w każdym trybie
  po: (l) => (l.auto === 1 ? 'Film +' : l.auto === 4 ? 'Co ' : 'Przerwa ') + l.po + ' s',
  start: (l) => (l.start ? 'Start ' + l.start + ' s' : 'Start zaraz'),
  seria: (l) => (l.seria > 1 ? 'Seria ' + l.seria : 'Jedno'),
}
AUTO.forEach((name, i) => {
  if (i) LABEL[name] = () => AUTO_NAME[i]
})

// Polecenie czuwania dla Pilota.
export const guard = (l) => ({ do: 'czuwaj', on: 1, co: l.auto, czul: l.czul, po: l.po, start: l.start, seria: l.seria, czas: l.czas })

// Kolejne zbliżenia w granicach, które podał telefon.
export function zoomTo(now, dir, min = 1, max = 1) {
  const steps = [0.5, 1, 2, 3, 5, 10].filter((z) => z > min && z < max).concat(min, Math.min(max, 10))
  const sorted = steps.sort((a, b) => a - b)
  if (dir > 0) return sorted.find((z) => z > now + 0.05) || sorted[sorted.length - 1]
  return sorted.reverse().find((z) => z < now - 0.05) || sorted[sorted.length - 1]
}

export const times = (z) => String(Math.round(z * 10) / 10).replace('.', ',') + '×'

export function clock(ms) {
  const s = Math.floor(ms / 1000)
  const pad = (n) => (n < 10 ? '0' + n : '' + n)
  const m = Math.floor(s / 60)
  return (m < 60 ? m : Math.floor(m / 60) + ':' + pad(m % 60)) + ':' + pad(s % 60)
}

// Miejsce obrazka w projekcie 480 px. Pod spodem zostaje pas na przyciski, a kadr widać prawie cały.
export function place(w, h) {
  const a = w / h
  const ph = a < 1 ? 356 : a > 1.5 ? 225 : 290
  const pw = ph * a
  return { x: 240 - pw / 2, y: a < 1 ? 18 : 206 - ph / 2, w: pw, h: ph }
}

// Zdjęcie do obejrzenia może być większe, rogi wychodzą lekko za okrągły brzeg.
export function placePhoto(w, h) {
  const k = Math.min(500 / Math.sqrt(w * w + h * h), 352 / h)
  return { x: 240 - (w * k) / 2, y: 206 - (h * k) / 2, w: w * k, h: h * k }
}

export const PROBLEM = {
  zajety: 'Inna apka używa aparatu',
  aparat: 'Aparat nie działa',
  miejsce: 'Brak miejsca w telefonie',
  zdjecie: 'Zdjęcie się nie udało',
  film: 'Film został przerwany',
  krotki: 'Film był za krótki',
  mikrofon: 'Brak zgody na mikrofon',
}
