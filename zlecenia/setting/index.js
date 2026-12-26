import { FRESH_MS, PRESETS, clean, errorText, fireUrl, token } from '../lib/zlecenia.js'

// Ustawienia w Zepp na telefonie: adres i token zadania, gotowe polecenia, pisanie z telefonu.
const ACCENT = '#c9572f'
const card = { background: '#ffffff', borderRadius: '18px', padding: '18px', marginBottom: '12px' }
const line = (value, style = {}) =>
  Text({ paragraph: true, style: { fontSize: '15px', lineHeight: '22px', color: '#33333a', ...style } }, value)
const head = (value) => line(value, { fontSize: '18px', fontWeight: '700', marginBottom: '6px' })
const label = { fontSize: '14px', color: '#6b6b73', marginTop: '12px' }
const field = { fontSize: '16px', color: '#1c1c1e', background: '#f2f2f5', borderRadius: '12px', padding: '10px', marginTop: '6px' }
const good = { color: '#157a4e', fontWeight: '600' }
const button = (value, onClick) =>
  Button({
    label: value,
    style: { display: 'block', width: '100%', borderRadius: '24px', height: '48px', fontSize: '16px', fontWeight: '600', marginTop: '14px', background: ACCENT, color: '#ffffff' },
    onClick,
  })

const result = (raw) => {
  if (!raw) return null
  if (/^\d+$/.test(raw)) {
    return Date.now() - Number(raw) < FRESH_MS
      ? line('Jeszcze nie wysłane. Jeśli to się nie zmieni za chwilę, otwórz Zlecenia na zegarku, wtedy pójdzie.', { marginTop: '12px' })
      : line(errorText({ error: 'stare' }), { marginTop: '12px', color: '#a4400f' })
  }
  try {
    const r = JSON.parse(raw)
    return r.ok
      ? line('Wysłane. Gdy zadanie się skończy, przyjdzie powiadomienie.', { marginTop: '12px', ...good })
      : line(errorText(r), { marginTop: '12px', color: '#a4400f' })
  } catch (e) {
    return null
  }
}

AppSettingsPage({
  build({ settingsStorage }) {
    const get = (key) => settingsStorage.getItem(key) || ''
    const url = fireUrl(get('adres'))
    const key = token(get('token'))
    const input = (name, title, placeholder, rows) =>
      TextInput({
        label: title,
        placeholder,
        multiline: !!rows,
        rows: rows || 1,
        value: get(name),
        labelStyle: label,
        subStyle: field,
        onChange: (v) => settingsStorage.setItem(name, v),
      })

    return View({ style: { padding: '14px', background: '#f2f2f5', minHeight: '100vh' } }, [
      View({ style: { ...card, background: ACCENT } }, [
        line('Zlecenia', { fontSize: '24px', lineHeight: '30px', fontWeight: '700', color: '#ffffff' }),
        line('Polecenia dla Claude Code z zegarka', { color: '#ffffff' }),
      ]),
      View({ style: card }, [
        head('Połączenie'),
        line('1. Otwórz stronę zadań, wejdź w „Zlecenia z zegarka” i wybierz Edit.'),
        line('2. Przy Trigger dodaj API i kliknij Generate token.'),
        line('3. Skopiuj tutaj adres i token. Token widać tylko raz.'),
        Link({ source: 'https://claude.ai/code/routines' }, line('Otwórz stronę zadań (claude.ai/code/routines)', { color: ACCENT, fontWeight: '600', marginTop: '8px' })),
        TextInput({
          label: 'Adres (Fire URL)',
          placeholder: 'https://api.anthropic.com/…/fire',
          value: url,
          labelStyle: label,
          subStyle: field,
          onChange: (v) => settingsStorage.setItem('adres', fireUrl(v)),
        }),
        // zapisanego tokenu nie pokazujemy
        TextInput({
          label: key ? 'Token zapisany, kończy się na ' + key.slice(-4) : 'Token',
          placeholder: key ? 'wklej nowy, żeby zmienić' : 'sk-ant-oat01-…',
          value: '',
          labelStyle: label,
          subStyle: field,
          onChange: (v) => token(v) && settingsStorage.setItem('token', token(v)),
        }),
        line(url && key ? 'Gotowe, możesz wysyłać.' : 'Brakuje: ' + [url ? '' : 'adresu', key ? '' : 'tokenu'].filter(Boolean).join(' i ') + '.', {
          marginTop: '12px',
          ...(url && key ? good : { color: '#a4400f' }),
        }),
      ]),
      View({ style: card }, [
        head('Napisz z telefonu'),
        input('szkic', 'Polecenie', 'np. sprawdź, czy strona działa', 4),
        button('Wyślij', () => {
          const text = clean(get('szkic'))
          // w trakcie wysyłania w wyniku jest godzina, po 25 sekundach można spróbować znowu
          if (!text || Date.now() - Number(get('wynik')) < 25000) return
          settingsStorage.setItem('wynik', String(Date.now()))
          settingsStorage.setItem('polecenie', JSON.stringify({ id: 't' + Date.now(), at: Date.now(), text }))
        }),
        result(get('wynik')),
      ].filter(Boolean)),
      View({ style: card }, [
        head('Gotowe polecenia'),
        line('Każde w osobnej linii. Pokazują się na zegarku.'),
        TextInput({
          label: '',
          multiline: true,
          rows: 6,
          value: get('gotowe') || PRESETS.join('\n'),
          subStyle: field,
          onChange: (v) => settingsStorage.setItem('gotowe', v),
        }),
      ]),
    ])
  },
})
