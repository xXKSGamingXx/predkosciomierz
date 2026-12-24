import { connectStatus } from '@zos/ble'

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
  telefon: ['Brak telefonu', 'Otwórz w nim Zepp i trzymaj go blisko.'],
  pilot: ['Włącz Pilota', 'Otwórz w telefonie apkę Pilot i przestaw przełącznik.'],
  stary: ['Stary Pilot', 'Zainstaluj w telefonie nowszą wersję Pilota.'],
  zgoda: ['Włącz podgląd', 'W telefonie otwórz Pilota i naciśnij „Włącz podgląd”.'],
  zgaszony: ['Telefon zgaszony', 'Odblokuj go i zostaw włączony ekran, na przykład w trybie kieszeni.'],
  odmowa: ['Nie połączono', 'Odrzucono w telefonie albo minął czas.'],
  kod: ['Ten sam kod?', 'Otwórz Pilota w telefonie i pozwól, jeśli kod się zgadza.'],
  blad: ['Coś poszło nie tak', 'Próbuję jeszcze raz.'],
}
