// Czysta logika: adres serwera, stan klim, nazwy. Bez modułów zegarka.

export const DEFAULT_PORT = 3002
export const TEMP_MIN = 16
export const TEMP_MAX = 30

export const MODES = [
  { id: 0, name: 'Auto', icon: 'auto', color: 0xbf5af2 },
  { id: 1, name: 'Chłodzenie', icon: 'cool', color: 0x0a84ff },
  { id: 2, name: 'Osuszanie', icon: 'dry', color: 0x40c8e0 },
  { id: 3, name: 'Wentylator', icon: 'fan', color: 0x30c9b0 },
  { id: 4, name: 'Grzanie', icon: 'heat', color: 0xff9f0a },
]

export function modeOf(id) {
  return MODES.find((m) => m.id === id) || MODES[0]
}

// "10.0.0.5" albo "10.0.0.5:8080". Zwraca null, gdy adres jest zły.
export function parseHost(text) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::(\d{1,5}))?$/.exec(text)
  if (!m) return null
  if (m.slice(1, 5).some((n) => Number(n) > 255)) return null
  const port = m[5] ? Number(m[5]) : DEFAULT_PORT
  if (port < 1 || port > 65535) return null
  return m.slice(1, 5).map(Number).join('.') + ':' + port
}

const FIELDS = ['Pow', 'Mod', 'SetTem', 'TemSen', 'WdSpd', 'Quiet', 'Tur', 'SwUpDn', 'Lig']

// Pełny stan serwera ma statystyki i automatyzacje. Przez Bluetooth idzie tylko to,
// co widać na zegarku.
export function compact(json) {
  if (!json || !Array.isArray(json.devices)) return null
  return json.devices.map((d) => {
    const from = d.status || {}
    const s = {}
    for (const f of FIELDS) if (typeof from[f] === 'number') s[f] = from[f]
    return { mac: String(d.mac), name: String(d.name || d.mac), on: !!d.online, frost: !!d.defrost, s }
  })
}

// Odpowiedź Pilota na to, co rozumie zegarek. Starszy Pilot nie zna Klimy,
// a nowy może nie mieć jej ustawionej. Wtedy { missing } i zostaje stara droga.
export function fromPilot(r) {
  if (r && r.ok) {
    if (!r.devices) return { ok: true }
    const devices = compact(r)
    return devices ? { devices, via: r.via } : { error: 'format', detail: '' }
  }
  const kind = r && r.e
  if (kind === 'brak') return { missing: 'setup' }
  if (kind === 'net' || kind === 'http' || kind === 'format' || kind === 'adres') return { error: kind, detail: String(r.opis || '') }
  return { missing: 'pilot' }
}

export function clampTemp(t) {
  return Math.max(TEMP_MIN, Math.min(TEMP_MAX, t))
}

export function describe(d) {
  if (!d.on) return 'Brak połączenia'
  if (!d.s.Pow) return 'Wyłączona'
  if (d.frost) return 'Odszranianie'
  const mode = modeOf(d.s.Mod)
  return mode.id === 3 ? mode.name : mode.name + ' ' + d.s.SetTem + '°'
}

export function summary(list, via) {
  const on = list.filter((d) => d.on && d.s.Pow).length
  const end = via === 'vpn' ? ' · VPN' : via === 'dom' ? ' · dom' : ''
  if (!list.length) return 'Serwer nie widzi klim'
  if (list.every((d) => !d.on)) return 'Klimy nie odpowiadają'
  return (on ? on + ' z ' + list.length + ' włączone' : 'Wszystkie wyłączone') + end
}

// Zmiana zrobiona na zegarku jest widoczna od razu i nie cofa się,
// zanim klima ją potwierdzi.
export class Pending {
  constructor(holdMs = 8000) {
    this.holdMs = holdMs
    this.map = {}
  }

  set(mac, change, now) {
    const p = this.map[mac] || (this.map[mac] = {})
    for (const k in change) p[k] = { v: change[k], until: now + this.holdMs }
  }

  drop(mac) {
    delete this.map[mac]
  }

  apply(list, now) {
    return list.map((d) => {
      const p = this.map[d.mac]
      if (!p) return d
      const s = { ...d.s }
      for (const k in p) {
        if (p[k].until <= now || d.s[k] === p[k].v) delete p[k]
        else s[k] = p[k].v
      }
      return { ...d, s }
    })
  }
}

// Co wiemy o połączeniu z domem:
// load pierwsze łączenie, long to samo, ale już długo, ok działa,
// slow działało, a teraz nie odpowiada, bad błąd, retry błąd i kolejna próba.
export class Link {
  constructor(longMs = 0) {
    this.longMs = longMs
    this.start(0, -1e9)
  }

  // świeża odpowiedź na innym ekranie znaczy, że tunel jeszcze stoi
  start(now, lastOk, freshMs = 10000) {
    this.connected = now - lastOk < freshMs
    this.error = ''
    this.begun = now
    this.asked = 0
  }

  ask(now) {
    this.asked = now
  }

  done(error) {
    this.asked = 0
    this.error = error || ''
    this.connected = !error
  }

  phase(now, slowMs = 1500) {
    if (this.connected) return this.asked && now - this.asked > slowMs ? 'slow' : 'ok'
    if (this.error) return this.asked ? 'retry' : 'bad'
    return this.longMs && now - this.begun > this.longMs ? 'long' : 'load'
  }
}
