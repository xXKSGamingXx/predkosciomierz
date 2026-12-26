import test from 'node:test'
import assert from 'node:assert/strict'
import { PRESETS, clean, fireUrl, outcome, presets, remember, token, when } from '../lib/zlecenia.js'

const URL = 'https://api.anthropic.com/v1/claude_code/routines/trig_01TEST/fire'

test('adres i token z tego, co się wklei', () => {
  assert.equal(fireUrl(URL), URL)
  assert.equal(fireUrl('curl -X POST ' + URL + ' \\\n -H "Authorization: Bearer sk-ant-oat01-abcdefghijkl"'), URL)
  assert.equal(token('Bearer sk-ant-oat01-abc_DEF-ghijkl"'), 'sk-ant-oat01-abc_DEF-ghijkl')
  assert.equal(fireUrl('https://example.com/trig_01TEST/fire'), URL, 'token nie idzie pod obcy adres')
  assert.equal(fireUrl('cokolwiek'), '')
  assert.equal(token(''), '')
})

test('odpowiedzi serwera', () => {
  assert.deepEqual(outcome(200, { type: 'routine_fire', claude_code_session_url: 'https://claude.ai/code/s' }), { ok: true, url: 'https://claude.ai/code/s' })
  assert.equal(outcome(200, null).error, 'format')
  assert.equal(outcome(401, { error: { message: 'x' } }).error, 'token')
  assert.equal(outcome(429, null).error, 'limit')
  assert.equal(outcome(503, null).error, 'serwer')
})

test('teksty i historia', () => {
  assert.equal(clean('  a \n b  '), 'a b')
  assert.deepEqual(presets(' \n'), PRESETS)
  assert.deepEqual(presets('jeden\n\ndwa'), ['jeden', 'dwa'])
  const l = remember([{ text: 'a', at: 1 }, { text: 'b', at: 2 }], 'b', 3)
  assert.deepEqual(l, [{ text: 'b', at: 3 }, { text: 'a', at: 1 }])
  const now = new Date(2026, 4, 10, 12, 0).getTime()
  assert.equal(when(now - 5 * 60000, now), '5 min temu')
  assert.equal(when(now - 3 * 3600000, now), 'dziś 9:00')
  assert.equal(when(now - 24 * 3600000, now), 'wczoraj 12:00')
})
