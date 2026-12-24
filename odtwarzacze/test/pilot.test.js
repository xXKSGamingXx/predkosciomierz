import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

// Składamy części tak jak zloz.sh i podstawiamy zegarek.
const load = async (app) => {
  const dir = mkdtempSync(join(tmpdir(), 'pilot-'))
  const root = new URL('..', import.meta.url).pathname
  cpSync(join(root, 'wspolne/lib'), join(dir, 'lib'), { recursive: true })
  cpSync(join(root, app, 'lib'), join(dir, 'lib'), { recursive: true })
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  return import(join(dir, 'lib/look.js'))
}

test('czas i odmiana', async () => {
  const { clock, plural } = await load('muza')
  assert.deepEqual([0, 999, 61000, 3600000, 36061000].map(clock), ['0:00', '0:00', '1:01', '1:00:00', '10:01:01'])
  assert.deepEqual([1, 2, 5, 12, 22].map((n) => plural(n, 'a', 'b', 'c')), ['1 a', '2 b', '5 c', '12 c', '22 b'])
})

test('każdy dział ma ikonę, która istnieje', async () => {
  const { existsSync } = await import('node:fs')
  for (const app of ['muza', 'audiopolka']) {
    const { iconOf } = await load(app)
    const names = ['Ulubione', 'Ostatnio grane', 'Mix na dziś', 'Utwory', 'Albumy', 'Wykonawcy', 'Playlisty', 'Gatunki', 'Serie', 'Wszystkie książki', 'Autorzy', 'Coś innego', '']
    const icons = names.map(iconOf)
    for (const i of icons) assert.ok(existsSync(new URL('../' + app + '/assets/default.r/' + i, import.meta.url)), i)
    assert.deepEqual(icons.slice(0, 7), ['heart', 'clock', 'mix', 'note', 'disc', 'person', 'list'].map((x) => 'dir_' + x + '.png'))
  }
})

test('okładka z telefonu albo stała zastępcza', async () => {
  const { coverOf, tintOf } = await load('audiopolka')
  const all = { k1: { b: 'data://x', c: 5 } }
  assert.equal(coverOf(all, 'k1', 'b', 'Lalka'), 'data://x')
  assert.equal(tintOf(all, 'k1', 'Lalka'), 5)
  assert.match(coverOf(all, 'k1', 's', 'Lalka'), /^cover[0-4]s\.png$/)
  assert.equal(coverOf({}, '', 's', 'Lalka'), coverOf(all, 'k1', 's', 'Lalka'))
})
