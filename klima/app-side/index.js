import { BaseSideService } from '@zeppos/zml/base-side'
import { compact, fromPilot } from '../lib/klima.js'

// Działa w apce Zepp na telefonie. Najpierw pyta Pilota: on sprawdza, czy telefon jest
// w domu, a poza domem zestawia VPN na czas korzystania z Klimy.
// Bez Pilota idzie siecią telefonu, a na końcu próbuje apki Klima na tym telefonie.
const PILOT = 'http://127.0.0.1:38222/zegarek'
const PHONE_APP = '127.0.0.1:38221'
const DIRECT_MS = 5000
// zestawienie VPN trwa kilka sekund
const PHONE_APP_MS = 12000
const PILOT_MS = 22000

let working = ''
let asker = ''

function call(url, method, body, ms) {
  const option = { url, method }
  if (body) {
    option.headers = { 'Content-Type': 'application/json' }
    option.body = JSON.stringify(body)
  }
  let timer
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms)
  })
  return Promise.race([fetch(option), limit]).then(
    (r) => {
      clearTimeout(timer)
      return r
    },
    (e) => {
      clearTimeout(timer)
      throw e
    }
  )
}

const server = (host, path, method, body) =>
  call('http://' + host + path, method, body, host === PHONE_APP ? PHONE_APP_MS : DIRECT_MS)

const parse = (res) => (typeof res.body === 'string' ? JSON.parse(res.body) : res.body)

// Odpowiedź dla zegarka albo { missing } gdy Pilota nie ma lub nie ma w nim Klimy.
async function pilot(question) {
  try {
    return fromPilot(parse(await call(PILOT, 'POST', { app: 'klima', kto: asker, ...question }, PILOT_MS)))
  } catch (e) {
    if (String((e && e.message) || e) === 'timeout') return { error: 'net', detail: 'Pilot nie odpowiedział na czas.' }
    return { missing: 'pilot' }
  }
}

function failure(res) {
  return { error: 'http', detail: String(res.status) }
}

async function readState(host, missing) {
  const hosts = [host, PHONE_APP]
  if (working === PHONE_APP) hosts.reverse()
  let problem = null
  for (const h of hosts) {
    try {
      const res = await server(h, '/api/state', 'GET')
      if (res.status && res.status !== 200) {
        problem = problem || failure(res)
        continue
      }
      const devices = compact(parse(res))
      if (!devices) {
        problem = problem || { error: 'format', detail: '' }
        continue
      }
      working = h
      return { devices, via: '' }
    } catch (e) {
      // próbujemy następnego adresu
    }
  }
  working = ''
  return problem || { error: missing, detail: '' }
}

async function state(req) {
  const r = await pilot({ do: 'stan', host: req.host })
  return r.missing ? readState(req.host, r.missing) : r
}

async function change(req) {
  const r = await pilot({ do: 'ustaw', host: req.host, mac: req.mac, values: req.values })
  if (!r.missing) return r
  if (!working) {
    const now = await readState(req.host, r.missing)
    if (now.error) return now
  }
  try {
    const res = await server(working, '/api/devices/' + encodeURIComponent(req.mac), 'POST', req.values)
    if (res.status && (res.status < 200 || res.status > 299)) return failure(res)
    return { ok: true }
  } catch (e) {
    working = ''
    return { error: r.missing, detail: '' }
  }
}

// Zegarek wyszedł z Klimy, więc VPN nie jest już potrzebny.
function leave(who) {
  if (who) call(PILOT, 'POST', { app: 'klima', do: 'wyjscie', kto: who }, 3000).catch(() => {})
}

AppSideService(
  BaseSideService({
    onInit() {},
    onRequest(req, res) {
      const done = (r) => res(null, r)
      const failed = (e) => res(null, { error: 'net', detail: String(e).slice(0, 80) })
      asker = req.who || ''
      if (req.method === 'klima.state') state(req).then(done, failed)
      if (req.method === 'klima.set') change(req).then(done, failed)
    },
    onCall(req) {
      if (req.method === 'klima.bye') leave(req.who)
    },
    onRun() {},
    onDestroy() {
      leave(asker)
    },
  })
)
