import { BaseSideService } from '@zeppos/zml/base-side'
import { compact } from '../lib/klima.js'

// Działa w apce Zepp na telefonie, więc idzie siecią telefonu:
// w domu po Wi-Fi, poza domem przez OpenVPN.
// Drugi adres to apka Klima na tym telefonie, która sama zestawia VPN.
const PHONE_APP = '127.0.0.1:38221'
const DIRECT_MS = 5000
// zestawienie VPN trwa kilka sekund
const PHONE_APP_MS = 12000

let working = ''

function call(host, path, method, body) {
  const option = { url: 'http://' + host + path, method }
  if (body) {
    option.headers = { 'Content-Type': 'application/json' }
    option.body = JSON.stringify(body)
  }
  let timer
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), host === PHONE_APP ? PHONE_APP_MS : DIRECT_MS)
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

function failure(res) {
  return { error: 'http', detail: String(res.status) }
}

async function readState(host) {
  const hosts = [host, PHONE_APP]
  if (working === PHONE_APP) hosts.reverse()
  let problem = null
  const net = {}
  for (const h of hosts) {
    try {
      const res = await call(h, '/api/state', 'GET')
      if (res.status && res.status !== 200) {
        problem = problem || failure(res)
        continue
      }
      const devices = compact(typeof res.body === 'string' ? JSON.parse(res.body) : res.body)
      if (!devices) {
        problem = problem || { error: 'format', detail: '' }
        continue
      }
      working = h
      return { devices }
    } catch (e) {
      net[h] = String((e && e.message) || e).slice(0, 40)
    }
  }
  working = ''
  return problem || { error: 'net', detail: 'Serwer: ' + net[host] + '\nApka: ' + net[PHONE_APP] }
}

async function change(host, mac, values) {
  if (!working) {
    const state = await readState(host)
    if (state.error) return state
  }
  try {
    const res = await call(working, '/api/devices/' + encodeURIComponent(mac), 'POST', values)
    if (res.status && (res.status < 200 || res.status > 299)) return failure(res)
    return { ok: true }
  } catch (e) {
    working = ''
    return { error: 'net', detail: String((e && e.message) || e).slice(0, 80) }
  }
}

AppSideService(
  BaseSideService({
    onInit() {},
    onRequest(req, res) {
      const done = (r) => res(null, r)
      const failed = (e) => res(null, { error: 'net', detail: String(e).slice(0, 80) })
      if (req.method === 'klima.state') readState(req.host).then(done, failed)
      if (req.method === 'klima.set') change(req.host, req.mac, req.values).then(done, failed)
    },
    onRun() {},
    onDestroy() {},
  })
)
