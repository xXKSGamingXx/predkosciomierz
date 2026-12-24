import { readJson, removeFile, writeJson } from './disk.js'
import { shared } from './shared.js'

// Podręczne okładki: { klucz: { b: duża, s: mała, c: kolor tła, at: kiedy użyta } }
const MAX = 120

export function covers() {
  const g = shared()
  return g.covers || (g.covers = readJson('okladki', {}))
}

// Inny ekran mógł w tym czasie coś dopisać.
export function reload() {
  shared().covers = null
}

// Prosi telefon o brakujące okładki. want: [klucz, wielkość]
export function want(list) {
  const all = covers()
  const at = Date.now()
  const missing = []
  for (const [k, z] of list) {
    if (!k) continue
    if (all[k]) all[k].at = at
    if ((!all[k] || !all[k][z]) && !missing.some((m) => m[0] === k && m[1] === z)) missing.push([k, z])
  }
  if (!missing.length) return
  try {
    const r = shared().messaging.call({ method: 'okladki', params: missing })
    if (r && r.catch) r.catch(() => {})
  } catch (e) {
    // telefon daleko, zostaje okładka zastępcza
  }
}

function keep(p, path) {
  const all = covers()
  const x = all[p.k] || (all[p.k] = {})
  const old = x[p.z]
  x[p.z] = path
  x.c = p.c || 0
  x.at = Date.now()
  if (old && old !== path) removeFile(old)
  const keys = Object.keys(all)
  if (keys.length > MAX) {
    keys.sort((a, b) => all[a].at - all[b].at)
    for (const k of keys.slice(0, keys.length - MAX)) {
      for (const z of ['b', 's']) if (all[k][z]) removeFile(all[k][z])
      delete all[k]
    }
  }
  writeJson('okladki', all)
}

export function receive(file) {
  const p = file && file.params
  if (!p || !p.k || (p.z !== 'b' && p.z !== 's')) return
  let done = false
  const change = (e) => {
    const s = (e && e.data && e.data.readyState) || file.readyState
    if (done || (s !== 'transferred' && s !== 'error' && s !== 'canceled')) return
    done = true
    if (s !== 'transferred') return
    const path = String(file.filePath || file.fileName)
    keep(p, path.indexOf('data://') === 0 ? path : 'data://download/' + path.replace(/^.*\//, ''))
    const g = shared()
    g.version = (g.version || 0) + 1
  }
  file.on('change', change)
  change()
}

// Wersja 1 trzymała nagrania na zegarku.
export const oldFiles = () => readJson('lib', []).length

export function removeOld() {
  for (const x of readJson('lib', [])) for (const p of x.parts || []) removeFile(p.f)
  const pictures = readJson('covers', {})
  for (const id in pictures) for (const z of ['b', 's']) if (pictures[id][z]) removeFile(pictures[id][z])
  for (const name of ['lib', 'covers', 'pos']) for (const end of ['.json', '.bak']) removeFile(name + end)
}
