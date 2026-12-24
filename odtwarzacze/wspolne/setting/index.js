import { CONFIG } from '../lib/config.js'

// Ustawienia apki w Zepp na telefonie: skąd wziąć Pilota i czy działa.
const books = CONFIG.kind === 'books'
const color = '#' + ('00000' + CONFIG.accent.toString(16)).slice(-6)
const ink = books ? '#06202d' : '#ffffff'
const card = { background: '#ffffff', borderRadius: '18px', padding: '18px', marginBottom: '12px' }
const line = (text, style = {}) =>
  Text({ paragraph: true, style: { fontSize: '15px', lineHeight: '22px', color: '#33333a', ...style } }, text)
const RESULT = {
  '...': 'Sprawdzam…',
  ok: 'Działa. Zegarek może sterować apką ' + CONFIG.name + '.',
  pilot: 'Pilot nie odpowiada. Otwórz go i włącz przełącznik.',
  brak: 'Pilot działa, ale nie widzi apki ' + CONFIG.name + ' na tym telefonie.',
  cisza: 'Pilot działa, ale ' + CONFIG.name + ' nie odpowiada. Otwórz ją raz i spróbuj ponownie.',
}

AppSettingsPage({
  build({ settingsStorage }) {
    const result = settingsStorage.getItem('wynik') || ''
    const check = [
      line('Połączenie', { fontSize: '18px', fontWeight: '700' }),
      Button({
        label: 'Sprawdź',
        style: { display: 'block', width: '100%', borderRadius: '24px', height: '48px', fontSize: '16px', fontWeight: '600', marginTop: '10px', background: color, color: ink },
        onClick: () => {
          settingsStorage.setItem('wynik', '...')
          settingsStorage.setItem('cmd', String(Date.now()))
        },
      }),
    ]
    if (result) check.push(line(RESULT[result] || 'Coś poszło nie tak. Spróbuj jeszcze raz.', { marginTop: '12px', color: result === 'ok' ? '#157a4e' : '#33333a' }))
    return View({ style: { padding: '14px', background: '#f2f2f5', minHeight: '100vh' } }, [
      View({ style: { ...card, background: color } }, [
        line(CONFIG.name, { fontSize: '24px', lineHeight: '30px', fontWeight: '700', color: ink }),
        line(books ? 'Pilot do audiobooków z telefonu' : 'Pilot do muzyki z telefonu', { color: ink }),
      ]),
      View({ style: card }, [
        line('Pilot na telefonie', { fontSize: '18px', fontWeight: '700' }),
        line(books ? 'Książki zostają w telefonie, zegarek tylko nimi steruje. Łączy je apka Pilot, musi być włączona.' : 'Muzyka zostaje w telefonie, zegarek tylko nią steruje. Łączy je apka Pilot, musi być włączona.'),
        Link({ source: 'https://github.com/xXKSGamingXx/predkosciomierz/raw/main/instalacja/pilot-1.1.0.apk' }, line('Pobierz Pilota', { color: '#5b3bb0', fontWeight: '600' })),
      ]),
      View({ style: card }, check),
    ])
  },
})
