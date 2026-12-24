import { addPart } from './library.js'
import { readJson, removeFile, writeJson } from './disk.js'
import { shared } from './shared.js'

// Okładki trzymamy osobno: { id: { b: duża, s: mała, c: kolor tła } }
export const covers = () => readJson('covers', {})

export function removeCover(id) {
  const all = covers()
  if (!all[id]) return
  for (const k of ['b', 's']) if (all[id][k]) removeFile(all[id][k])
  delete all[id]
  writeJson('covers', all)
}

// Telefon dostaje listę, żeby w Zepp dało się dobrać okładki.
export function tell() {
  try {
    const all = covers()
    const params = readJson('lib', []).map((x) => ({ id: x.id, t: x.t, a: x.a, ...(all[x.id] ? { o: 1 } : {}) }))
    const r = shared().messaging.call({ method: 'lib', params })
    if (r && r.catch) r.catch(() => {})
  } catch (e) {
    // telefon jest daleko, powiemy przy następnym otwarciu
  }
}

function keepCover(p, path) {
  const all = covers()
  const x = all[p.id] || (all[p.id] = {})
  const old = x[p.cover]
  x[p.cover] = path
  x.c = p.color || 0
  writeJson('covers', all)
  if (old && old !== path) removeFile(old)
}

// Odbiór plików z telefonu. Postęp czytają strony z globalData.transfer.
export function receive(file) {
  if (!file || !file.params || !file.params.id) return
  const g = shared()
  const p = file.params
  const show = (part) => {
    if (p.cover) return
    g.transfer = { t: p.t, pct: Math.floor(((p.i + part) / p.n) * 100), at: Date.now() }
  }
  let done = false
  const change = (e) => {
    const s = (e && e.data && e.data.readyState) || file.readyState
    if (done || (s !== 'transferred' && s !== 'error' && s !== 'canceled')) return
    done = true
    if (s !== 'transferred') {
      g.transfer = null
      return
    }
    const path = String(file.filePath || file.fileName)
    const local = path.indexOf('data://') === 0 ? path : 'data://download/' + path.replace(/^.*\//, '')
    if (p.cover) keepCover(p, local)
    else {
      const list = readJson('lib', [])
      const old = addPart(list, p, local)
      writeJson('lib', list)
      if (old) removeFile(old)
    }
    g.version = (g.version || 0) + 1
    if (p.cover) return
    if (p.i + 1 >= p.n) g.transfer = null
    else show(1)
  }
  show(0)
  file.on('progress', (e) => {
    if (!done && e.data.fileSize) show(e.data.loadedSize / e.data.fileSize)
  })
  file.on('change', change)
  change()
}
