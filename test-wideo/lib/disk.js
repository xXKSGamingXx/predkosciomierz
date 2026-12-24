import { closeSync, openAssetsSync, readFileSync, readSync, rmSync, statAssetsSync, writeFileSync } from '@zos/fs'

export function load(name) {
  try {
    const raw = readFileSync({ path: name, options: { encoding: 'utf8' } })
    return raw ? JSON.parse(raw) : null
  } catch (e) {
    return null
  }
}

export function save(name, value) {
  try {
    writeFileSync({ path: name, data: JSON.stringify(value), options: { encoding: 'utf8' } })
  } catch (e) {
    // test leci dalej, najwyżej nie zapamięta wyniku
  }
}

// Przepisuje obrazek z apki do pamięci, tak jak zrobiłby to odebrany film.
export function copyAsset(from, to) {
  const { size } = statAssetsSync({ path: from })
  const buffer = new ArrayBuffer(size)
  const fd = openAssetsSync({ path: from })
  readSync({ fd, buffer })
  closeSync({ fd })
  writeFileSync({ path: to, data: buffer })
  return size
}

export function remove(path) {
  try {
    rmSync({ path })
  } catch (e) {
    // pliku już nie ma
  }
}
