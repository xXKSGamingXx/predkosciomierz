import { connectStatus } from '@zos/ble'

export const VERSION = '1.1.3'

// Pytanie do telefonu. Zawsze oddaje obiekt, błąd ma pole e.
export function ask(method, params = {}, timeout = 10000) {
  if (!connectStatus()) return Promise.resolve({ e: 'telefon' })
  let sent
  try {
    sent = getApp()._options.globalData.messaging.request({ method, params }, { timeout })
  } catch (e) {
    return Promise.resolve({ e: 'telefon' })
  }
  return sent.then(
    (r) => r || { e: 'telefon' },
    () => ({ e: 'telefon' })
  )
}

export const TEXTS = {
  telefon: ['Brak telefonu', 'Podejdź bliżej i sprawdź, czy działa w nim Zepp.'],
  pilot: ['Włącz Pilota', 'Otwórz w telefonie apkę Pilot i przestaw przełącznik.'],
  stary: ['Stary Pilot', 'Zainstaluj w telefonie Pilota 1.4.0 lub nowszego.'],
  aparat: ['Włącz aparat', 'Otwórz w telefonie Pilota i naciśnij „Włącz aparat”. Potem możesz go zgasić.'],
  odmowa: ['Nie połączono', 'Odrzucono w telefonie albo minął czas.'],
  kod: ['Ten sam kod?', 'Otwórz Pilota w telefonie i pozwól, jeśli kod się zgadza.'],
  ciemno: ['Telefon nie daje obrazu', 'W Pilocie wyłącz aparat i włącz go jeszcze raz. Próbuję dalej.'],
  zator: ['Obraz nie dochodzi', 'Zamknij Zepp w telefonie i otwórz go jeszcze raz. Próbuję dalej.'],
  blad: ['Coś poszło nie tak', 'Próbuję jeszcze raz.'],
}
