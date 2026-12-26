import { BaseSideService } from '@zeppos/zml/base-side'
import { FRESH_MS, clean, fireUrl, outcome, presets, token } from '../lib/zlecenia.js'

// Działa w apce Zepp na telefonie. Adres i token zostają tutaj, zegarek ich nie dostaje.
const LIMIT_MS = 17000
const store = () => settings.settingsStorage
const read = (key) => store().getItem(key) || ''
const sent = {}

async function fire(text) {
  const url = fireUrl(read('adres'))
  const key = token(read('token'))
  if (!url || !key) return { error: 'setup', detail: '' }
  let timer
  const limit = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ late: true }), LIMIT_MS)
  })
  try {
    const res = await Promise.race([
      fetch({
        url,
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + key,
          'anthropic-version': '2023-06-01',
          'anthropic-beta': 'experimental-cc-routine-2026-04-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text }),
      }),
      limit,
    ])
    if (res.late) return { error: 'czas', detail: '' }
    let body = null
    try {
      body = typeof res.body === 'string' ? JSON.parse(res.body) : res.body
    } catch (e) {
      body = null
    }
    return outcome(res.status, body)
  } catch (e) {
    return { error: 'siec', detail: String((e && e.message) || e).slice(0, 80) }
  } finally {
    clearTimeout(timer)
  }
}

// Każde polecenie ma numer. Drugi raz z tym samym numerem idzie w sieć tylko wtedy,
// gdy pierwsze na pewno nie ruszyło.
function once(id, value) {
  const text = clean(value)
  if (!text) return Promise.resolve({ error: 'pusty', detail: '' })
  if (!sent[id]) {
    sent[id] = fire(text).then((r) => {
      if (r.error && r.error !== 'czas') delete sent[id]
      return r
    })
  }
  return sent[id]
}

// Polecenie z ustawień. Gdy ta część spała, bierze je przy starcie, ale każde tylko raz i tylko świeże.
async function fromSettings(raw) {
  let q
  try {
    q = JSON.parse(raw)
  } catch (e) {
    return
  }
  if (!q || !q.id || read('podjete') === q.id) return
  store().setItem('podjete', q.id)
  const r = Date.now() - q.at < FRESH_MS ? await once(q.id, q.text) : { error: 'stare', detail: '' }
  store().setItem('wynik', JSON.stringify({ id: q.id, ...r }))
}

AppSideService(
  BaseSideService({
    onInit() {
      store().addListener('change', ({ key, newValue }) => {
        if (key === 'polecenie' && newValue) fromSettings(newValue)
      })
      fromSettings(read('polecenie'))
    },
    onRequest(req, res) {
      if (req.method === 'stan') {
        res(null, { gotowy: !!(fireUrl(read('adres')) && token(read('token'))), gotowe: presets(read('gotowe')) })
      }
      if (req.method === 'wyslij') once(req.id, req.text).then((r) => res(null, r))
    },
    onRun() {},
    onDestroy() {},
  })
)
