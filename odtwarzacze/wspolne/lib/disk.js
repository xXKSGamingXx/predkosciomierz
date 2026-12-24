import { readFileSync, renameSync, rmSync, writeFileSync } from '@zos/fs'

export function readJson(name, fallback) {
  for (const path of [name + '.json', name + '.bak']) {
    try {
      const raw = readFileSync({ path, options: { encoding: 'utf8' } })
      if (raw) return JSON.parse(raw)
    } catch (e) {
      // próbujemy kopii
    }
  }
  return fallback
}

// Stary plik zostaje jako kopia, gdyby zapis się urwał.
export function writeJson(name, value) {
  try {
    const data = JSON.stringify(value)
    try {
      rmSync({ path: name + '.bak' })
      renameSync({ oldPath: name + '.json', newPath: name + '.bak' })
    } catch (e) {
      // pierwszy zapis
    }
    writeFileSync({ path: name + '.json', data, options: { encoding: 'utf8' } })
    return true
  } catch (e) {
    return false
  }
}

export function removeFile(file) {
  try {
    rmSync({ path: file.replace('data://', '') })
  } catch (e) {
    // pliku już nie ma
  }
}
