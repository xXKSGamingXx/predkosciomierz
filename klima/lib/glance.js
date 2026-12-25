import { push } from '@zos/router'
import { Pending } from './klima.js'
import { ask, bye, load, save } from './watch.js'

// Wspólna część ekranów przy tarczy: pełnego i karty.
// Zegarek nie obiecuje tam połączenia z telefonem. Gdy telefon odpowiada, klima
// przełącza się na miejscu. Gdy nie, otwiera się apka i ona wykonuje polecenie.
const PROBE_MS = 15000
const WAIT_MS = 2500
const POLL_MS = 8000

const messaging = () => getApp()._options.globalData.messaging
const phone = { request: (data, option) => messaging().request(data, option), call: (data) => messaging().call(data) }
const WHO = 'bok'

export const openApp = () => push({ url: 'page/index' })
export const openUnit = (mac) => push({ url: 'page/device', params: JSON.stringify({ mac }) })

export function createGlance(draw) {
  let round = 0 // odpowiedzi sprzed zejścia z ekranu już nas nie obchodzą
  let timer
  let live = false
  let probe = null
  let error = ''
  let host = ''
  let list = []
  let tapped = false
  const pending = new Pending()

  const units = () => pending.apply(list, Date.now())
  const show = () => draw({ list: units(), live, error, host })

  function take(r, mine) {
    if (mine !== round) return false
    live = r.error !== 'phone'
    error = r.error || ''
    return true
  }

  function check() {
    if (probe || !host) return
    const mine = round
    probe = ask(phone, { method: 'klima.state', who: WHO, host }, PROBE_MS).then((r) => {
      if (!take(r, mine)) return false
      probe = null
      if (!r.error) {
        list = r.devices
        save('list', list)
      }
      show()
      return live
    })
  }

  function send(mac, values) {
    const mine = round
    pending.set(mac, values, Date.now())
    show()
    ask(phone, { method: 'klima.set', who: WHO, host, mac, values }).then((r) => {
      if (!take(r, mine)) return
      if (r.error) pending.drop(mac)
      else check()
      show()
    })
  }

  return {
    resume() {
      round++
      live = false
      probe = null
      error = ''
      tapped = false
      host = load('host', '')
      list = load('list', [])
      clearInterval(timer)
      timer = setInterval(check, POLL_MS)
      show()
      check()
    },

    pause() {
      round++
      if (!timer) return
      clearInterval(timer)
      timer = null
      bye(phone, WHO)
    },

    toggle(mac) {
      const d = units().find((x) => x.mac === mac)
      if (!d || !d.on || tapped) return
      const values = { Pow: d.s.Pow ? 0 : 1 }
      if (live) return send(mac, values)
      tapped = true
      const mine = round
      let done = false
      const finish = (ok) => {
        if (done || mine !== round) return
        done = true
        tapped = false
        if (ok) send(mac, values)
        else push({ url: 'page/device', params: JSON.stringify({ mac, set: values, at: Date.now() }) })
      }
      if (!probe) return finish(false)
      probe.then(finish)
      setTimeout(() => finish(false), WAIT_MS)
    },
  }
}

export function headline(v, summary) {
  if (!v.host) return 'Podaj adres w aplikacji'
  if (v.error === 'phone') return 'Otwórz Zepp w telefonie'
  if (v.error) return 'Nie widzę domu'
  return v.list.length ? summary(v.list) : 'Łączę…'
}
