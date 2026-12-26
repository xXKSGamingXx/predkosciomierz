// Czysta logika, bez zegarka i bez sieci.
export const MAX_TEXT = 2000
export const HISTORY = 8
export const FRESH_MS = 600000 // polecenie z telefonu czeka najwyżej 10 minut
export const PRESETS = [
  'Co nowego w moich projektach? Krótko.',
  'Najważniejsze wiadomości z dziś w trzech zdaniach.',
  'Zaproponuj jedną rzecz do ulepszenia w moich projektach.',
]

const HOST = 'https://api.anthropic.com/v1/claude_code/routines/'

// Można wkleić sam adres, sam identyfikator albo cały przykład z curl.
// Token idzie tylko pod oficjalny adres, więc z wklejonego tekstu bierzemy sam identyfikator.
export function fireUrl(pasted) {
  const m = /trig_[A-Za-z0-9]+/.exec(pasted || '')
  return m ? HOST + m[0] + '/fire' : ''
}

export function token(pasted) {
  const m = /sk-ant-oat[A-Za-z0-9_-]{10,}/.exec(pasted || '')
  return m ? m[0] : ''
}

export const clean = (text) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT)

export function presets(pasted) {
  const list = String(pasted || '').split('\n').map(clean).filter(Boolean)
  return (list.length ? list : PRESETS).slice(0, 8)
}

// Odpowiedź serwera na wynik dla zegarka
export function outcome(status, body) {
  if (status === 200 && body && body.type === 'routine_fire') return { ok: true, url: body.claude_code_session_url || '' }
  if (status === 200) return { error: 'format', detail: '' }
  const why = (body && body.error && body.error.message) || ''
  const known = { 400: 'pauza', 401: 'token', 403: 'dostep', 404: 'brak', 429: 'limit' }
  return { error: known[status] || 'serwer', detail: String(why || status).slice(0, 120) }
}

const ERRORS = {
  phone: 'Brak połączenia z telefonem. Otwórz na nim Zepp.',
  setup: 'Najpierw wklej adres i token w ustawieniach Zleceń w Zepp.',
  siec: 'Telefon nie ma internetu.',
  czas: 'Nie wiem, czy doszło. Zanim wyślesz znowu, zajrzyj do apki Claude.',
  pauza: 'Zadanie jest wstrzymane albo odrzuciło polecenie.',
  token: 'Token jest zły albo wygasł. Wygeneruj nowy.',
  dostep: 'To konto nie ma dostępu do zadań w chmurze.',
  brak: 'Nie ma takiego zadania. Sprawdź adres.',
  limit: 'Za dużo poleceń naraz. Spróbuj później.',
  serwer: 'Serwer ma teraz problem. Spróbuj za chwilę.',
  stare: 'Nie wysłano, minęło za dużo czasu. Wyślij jeszcze raz.',
  format: 'Serwer odpowiedział inaczej niż zwykle.',
}
export const errorText = (r) => ERRORS[r.error] || 'Nie udało się wysłać.'

// Po tych błędach nie wiadomo, czy polecenie ruszyło
export const unsure = (r) => r.error === 'czas' || r.error === 'phone'

export function remember(list, text, at) {
  return [{ text, at }].concat(list.filter((x) => x.text !== text)).slice(0, HISTORY)
}

const pad = (n) => (n < 10 ? '0' + n : '' + n)
export function when(at, now) {
  const min = Math.floor((now - at) / 60000)
  if (min < 1) return 'przed chwilą'
  if (min < 60) return min + ' min temu'
  const a = new Date(at)
  const clock = a.getHours() + ':' + pad(a.getMinutes())
  const day = (t) => new Date(t).setHours(0, 0, 0, 0)
  const days = Math.round((day(now) - day(at)) / 86400000)
  if (days === 0) return 'dziś ' + clock
  if (days === 1) return 'wczoraj ' + clock
  return a.getDate() + '.' + pad(a.getMonth() + 1) + ' ' + clock
}
