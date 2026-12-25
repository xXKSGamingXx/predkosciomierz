import test from 'node:test'
import assert from 'node:assert/strict'
import { Link, Pending, clampTemp, compact, describe, fromPilot, parseHost, summary } from '../lib/klima.js'

test('adres serwera', () => {
  assert.equal(parseHost('10.0.0.5'), '10.0.0.5:3002')
  assert.equal(parseHost('10.0.0.5:8080'), '10.0.0.5:8080')
  for (const bad of ['', '10.0.0', '10.0.0.256', '10.0.0.5:', '10.0.0.5:99999', '10.0.0.5:0', '1.2.3.4.5'])
    assert.equal(parseHost(bad), null, bad)
})

const raw = {
  devices: [
    { mac: 'aa', name: 'Salon', online: true, defrost: false, status: { Pow: 1, Mod: 4, SetTem: 22, TemSen: 20, x: 1 }, info: { a: 1 } },
    { mac: 'bb', name: 'Biuro', online: false, status: null },
  ],
  days: [1, 2, 3],
}

test('stan jest odchudzony i opisany', () => {
  const list = compact(raw)
  assert.deepEqual(list[0], { mac: 'aa', name: 'Salon', on: true, frost: false, s: { Pow: 1, Mod: 4, SetTem: 22, TemSen: 20 } })
  assert.equal(describe(list[0]), 'Grzanie 22°')
  assert.equal(describe(list[1]), 'Brak połączenia')
  assert.equal(summary(list), '1 z 2 włączone')
  assert.equal(compact({ hello: 1 }), null)
  assert.equal(compact(null), null)
})

test('temperatura ma granice', () => {
  assert.equal(clampTemp(15), 16)
  assert.equal(clampTemp(31), 30)
})

test('zmiana nie cofa się przed potwierdzeniem i wygasa', () => {
  const p = new Pending(8000)
  const list = compact(raw)
  p.set('aa', { SetTem: 24 }, 0)
  assert.equal(p.apply(list, 1000)[0].s.SetTem, 24)
  assert.equal(p.apply(list, 9000)[0].s.SetTem, 22)
  p.set('aa', { Pow: 0 }, 0)
  p.apply([{ ...list[0], s: { ...list[0].s, Pow: 0 } }], 10)
  assert.equal(p.apply(list, 20)[0].s.Pow, 1, 'po potwierdzeniu liczy się serwer')
})

test('odpowiedzi Pilota', () => {
  const list = fromPilot({ ok: true, via: 'vpn', devices: raw.devices })
  assert.equal(list.via, 'vpn')
  assert.equal(summary(list.devices, list.via), '1 z 2 włączone · VPN')
  assert.deepEqual(fromPilot({ ok: true, via: 'dom' }), { ok: true })
  assert.deepEqual(fromPilot({ e: 'net', opis: 'cisza' }), { error: 'net', detail: 'cisza' })
  assert.deepEqual(fromPilot({ e: 'http', opis: 500 }), { error: 'http', detail: '500' })
  assert.deepEqual(fromPilot({ e: 'brak', opis: '' }), { missing: 'setup' })
  for (const old of [{ e: 'nieznana' }, { e: 'blad' }, {}, null]) assert.deepEqual(fromPilot(old), { missing: 'pilot' })
})

test('stan połączenia', () => {
  const l = new Link(8000)
  l.start(100000, 0)
  l.ask(100000)
  assert.equal(l.phase(101000), 'load')
  assert.equal(l.phase(109000), 'long')
  l.done('')
  assert.equal(l.phase(109100), 'ok')
  l.ask(120000)
  assert.equal(l.phase(121000), 'ok')
  assert.equal(l.phase(122000), 'slow')
  l.done('net')
  assert.equal(l.phase(122100), 'bad')
  l.ask(125000)
  assert.equal(l.phase(125100), 'retry')
  l.start(130000, 125000)
  assert.equal(l.phase(130000), 'ok', 'inny ekran był przed chwilą połączony')
  assert.equal(new Link().phase(99999), 'load')
})
