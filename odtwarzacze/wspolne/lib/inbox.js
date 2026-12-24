import { addPart } from './library.js'
import { readJson, removeFile, writeJson } from './disk.js'
import { shared } from './shared.js'

// Odbiór plików z telefonu. Postęp czytają strony z globalData.transfer.
export function receive(file) {
  if (!file || !file.params || !file.params.id) return
  const g = shared()
  const p = file.params
  const show = (part) => {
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
    const list = readJson('lib', [])
    const old = addPart(list, p, path.indexOf('data://') === 0 ? path : 'data://download/' + path.replace(/^.*\//, ''))
    writeJson('lib', list)
    if (old) removeFile(old)
    g.version = (g.version || 0) + 1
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
