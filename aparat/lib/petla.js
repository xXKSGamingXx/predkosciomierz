import { ask } from './phone.js'

// Zegarek sam prosi o każdą paczkę obrazu i czeka na odpowiedź. Telefon niczego nie wysyła
// z własnej woli, bo Zepp zamyka swoją część, gdy nikt na nią nie czeka.
const ASK_MS = 18000
const QUIET_MS = 4000 // po tylu sprawdzamy, czy Zepp jeszcze odpowiada
const LAST_MS = 700 // tyle po pliku czekamy jeszcze na samą odpowiedź
const ARRIVE_MS = 1500 // tyle dajemy pierwszemu plikowi, zanim poprosimy o obraz w odpowiedzi

/**
 * params: co wysłać z prośbą albo null, gdy obraz jest niepotrzebny
 * got: odpowiedź telefonu
 */
export function createLoop(params, got) {
  let on = false
  let busy = 0
  let turn = 0
  let askedAt = 0
  let nextAt = 0
  let checkedAt = 0
  let aliveAt = 0
  let fresh = true
  let nr = ''
  let files = 0
  let lost = 0
  let inline = false
  // numer tego otwarcia apki, żeby spóźniona paczka z poprzedniego nie udawała świeżej
  const ses = Date.now().toString(36)

  function check() {
    checkedAt = Date.now()
    return ask('zyje', {}, 6000).then((r) => {
      if (r.e) return false
      aliveAt = Date.now()
      return true
    })
  }

  function answer(r) {
    const now = Date.now()
    // Zepp odpowiada, ale ta jedna odpowiedź przepadła
    if (r.e === 'telefon' && aliveAt > askedAt) r = { e: 'zator', d: { co: 'bez odpowiedzi' } }
    else if (r.e !== 'telefon') aliveAt = now
    nr = r.e === 'kod' ? r.nr : ''
    fresh = !!r.e || !!r.para
    nextAt = r.e ? now + (r.e === 'kod' ? 700 : 1200) : 0
    if (r.obraz && !r.p) {
      // telefon mówi, że wysłał, a plik jeszcze się nie pokazał
      if (!files) nextAt = now + ARRIVE_MS
      lost++
      if (lost > (files ? 3 : 1)) inline = true
    }
    got(r)
  }

  function step() {
    const now = Date.now()
    if (!on) return
    if (busy) {
      if (now - askedAt > QUIET_MS && now - checkedAt > QUIET_MS) check()
      return
    }
    if (now < nextAt) return
    if (!files && lost) inline = true
    const q = params()
    if (!q) return
    const my = (busy = ++turn)
    askedAt = now
    ask('daj', { ...q, ses, ...(fresh ? { nowy: 1 } : {}), ...(nr ? { nr } : {}), ...(inline ? { wprost: 1 } : {}) }, ASK_MS).then((r) => {
      if (busy !== my || !on) return
      busy = 0
      answer(r)
      step()
    })
  }

  return {
    start() {
      if (on) return
      on = true
      busy = 0
      nextAt = 0
      fresh = true
      // najpierw samo „czy jesteś”, żeby było widać, na czym stoi łączenie
      check().then(step)
    },
    stop() {
      on = false
      busy = 0
    },
    step,
    ses,
    alive: () => aliveAt > 0,
    inline: () => inline,
    /** plik z obrazem doszedł */
    arrived() {
      files++
      lost = 0
      inline = false
      const my = busy
      if (my) {
        setTimeout(() => {
          if (!on || busy !== my) return
          busy = 0
          fresh = false
          step()
        }, LAST_MS)
      }
    },
  }
}

// Krótki ślad łączenia, żeby ze zdjęcia zegarka było widać, który krok zawodzi.
export function describe(version, d) {
  if (!d) return version
  const parts = [version]
  if (d.zepp !== undefined) parts.push('Zepp ' + d.zepp + ' s')
  if (d.pilot !== undefined) parts.push('Pilot ' + d.pilot + ' ms')
  if (d.plik) parts.push('plik ' + (d.plik === 'ok' ? d.wysylka + ' ms' : d.plik))
  if (d.co) parts.push(d.co)
  return parts.join(' · ')
}
