import { CONFIG } from '../lib/config.js'

// Ustawienia apki w Zepp na telefonie: wybór MP3 i postęp wysyłania.
const books = CONFIG.kind === 'books'
const color = '#' + ('00000' + CONFIG.accent.toString(16)).slice(-6)
const ink = books ? '#06202d' : '#ffffff'
const MAX_ITEMS = 60
const card = { background: '#ffffff', borderRadius: '18px', padding: '18px', marginBottom: '12px' }
const line = (text, style = {}) =>
  Text({ paragraph: true, style: { fontSize: '15px', lineHeight: '22px', color: '#33333a', ...style } }, text)
const pill = { display: 'block', width: '100%', borderRadius: '24px', height: '48px', fontSize: '16px', fontWeight: '600' }

AppSettingsPage({
  build({ settingsStorage }) {
    let s = null
    try {
      s = JSON.parse(settingsStorage.getItem('status') || 'null')
    } catch (e) {
      // jeszcze nic nie wysłano
    }
    let items = []
    try {
      items = JSON.parse(settingsStorage.getItem('items') || '[]')
    } catch (e) {
      // zegarek jeszcze nic nie powiedział
    }
    const send = (cmd) => settingsStorage.setItem('cmd', JSON.stringify({ ...cmd, at: Date.now() }))
    const picker = typeof FileInput === 'function'
    const rows = []

    rows.push(
      View({ style: { ...card, background: color } }, [
        line(CONFIG.name, { fontSize: '24px', lineHeight: '30px', fontWeight: '700', color: ink }),
        line(books ? 'Audiobooki prosto z zegarka' : 'Twoja muzyka prosto z zegarka', { color: ink }),
      ])
    )

    const add = [line(books ? 'Dodaj książkę' : 'Dodaj piosenkę', { fontSize: '18px', fontWeight: '700' })]
    add.push(line('Otwórz apkę ' + CONFIG.name + ' na zegarku i wybierz plik MP3. Ten ekran zostaw otwarty, aż skończy wysyłać.'))
    if (books) {
      add.push(
        TextInput({
          label: 'Tytuł książki',
          placeholder: 'Puste: tytuł z pliku',
          settingsKey: 'book',
          labelStyle: { fontSize: '14px', color: '#77777f' },
          subStyle: { fontSize: '16px', color: '#111114', padding: '8px 0' },
        })
      )
      add.push(line('Książka w kilku plikach: wybieraj je po kolei, pliki o tym samym tytule złożą się w jedną.', { color: '#77777f' }))
    }
    if (picker) {
      add.push(
        FileInput({
          btnText: 'Wybierz plik MP3',
          params: { source: 'mp3' },
          onChange(file) {
            const name = (file && file.name) || 'plik'
            settingsStorage.setItem('status', JSON.stringify({ text: 'Wczytuję: ' + name, pct: -1, state: 'work' }))
          },
          onError(e) {
            settingsStorage.setItem(
              'status',
              JSON.stringify({ text: 'Nie udało się wybrać pliku: ' + ((e && e.message) || e), pct: -1, state: 'error' })
            )
          },
        })
      )
    } else {
      add.push(line('Ta wersja Zepp nie ma wyboru plików. Wklej link do pliku MP3.', { color: '#b45309' }))
      add.push(
        TextInput({
          label: 'Link do MP3',
          placeholder: 'https://...',
          settingsKey: 'link',
          labelStyle: { fontSize: '14px', color: '#77777f' },
          subStyle: { fontSize: '16px', color: '#111114', padding: '8px 0' },
        })
      )
      add.push(
        Button({
          label: 'Pobierz i wyślij',
          style: { ...pill, background: color, color: ink },
          onClick: () => send({ do: 'link', url: (settingsStorage.getItem('link') || '').replace(/^"|"$/g, '').trim() }),
        })
      )
    }
    rows.push(View({ style: card }, add))

    if (s && s.text) {
      const box = [line(s.text, { color: s.state === 'error' || s.state === 'stopped' ? '#b42318' : '#33333a' })]
      if (s.pct >= 0) {
        box.push(
          View({ style: { height: '8px', borderRadius: '4px', background: '#e6e6ea', margin: '12px 0 6px' } }, [
            View({ style: { height: '8px', borderRadius: '4px', background: color, width: Math.max(3, s.pct) + '%' } }, []),
          ])
        )
        box.push(line(s.pct + '%', { color: '#77777f' }))
      }
      if (s.state === 'stopped')
        box.push(
          Button({ label: 'Wznów', style: { ...pill, background: color, color: ink, marginTop: '10px' }, onClick: () => send({ do: 'resume' }) })
        )
      if (s.state === 'stopped' || (s.state === 'work' && s.pct >= 0))
        box.push(
          Button({ label: 'Anuluj', style: { ...pill, background: '#ececf0', color: '#33333a', marginTop: '10px' }, onClick: () => send({ do: 'cancel' }) })
        )
      rows.push(View({ style: card }, box))
    }

    if (items.length) {
      const list = [
        line('Okładki', { fontSize: '18px', fontWeight: '700' }),
        line('Najpierw okładka zapisana w pliku MP3. Gdy jej nie ma, apka może poszukać oryginalnej w internecie.'),
        Toggle({
          label: 'Szukaj sama',
          value: settingsStorage.getItem('auto') !== 'false',
          onChange: (on) => settingsStorage.setItem('auto', String(on)),
        }),
        line(
          'Wysyła tylko tytuł i autora do ' + (books ? 'Apple, Google Books i Open Library.' : 'Apple.'),
          { fontSize: '13px', lineHeight: '18px', color: '#77777f', margin: '6px 0 10px' }
        ),
      ]
      if (items.some((x) => !x.o))
        list.push(
          Button({ label: 'Znajdź brakujące', style: { ...pill, background: color, color: ink }, onClick: () => send({ do: 'find' }) })
        )
      // bez okładki na górze
      const sorted = items.filter((x) => !x.o).concat(items.filter((x) => x.o))
      sorted.slice(0, MAX_ITEMS).forEach((x) => {
        const row = [
          line(x.t, { fontWeight: '600', color: '#111114' }),
          line((x.a ? x.a + ', ' : '') + (x.o ? 'ma okładkę' : 'bez okładki'), { fontSize: '13px', lineHeight: '18px', color: x.o ? '#77777f' : '#b45309' }),
        ]
        if (picker) row.push(FileInput({ btnText: 'Wybierz obraz', params: { source: 'cover', id: x.id }, onChange() {}, onError() {} }))
        list.push(View({ style: { borderTop: '1px solid #e6e6ea', padding: '12px 0', marginTop: '12px' } }, row))
      })
      rows.push(View({ style: card }, list))
    }

    rows.push(
      View({ style: card }, [
        line('Zegarek gra tylko MP3. Pliki idą przez Bluetooth, więc ' + (books ? 'długa książka może się wysyłać bardzo długo.' : 'jedna piosenka może iść kilka minut.')),
        line('Dźwięk leci z głośnika zegarka albo ze słuchawek sparowanych z zegarkiem.', { color: '#77777f', marginTop: '8px' }),
      ])
    )
    return View({ style: { background: '#f2f2f5', padding: '14px', minHeight: '100vh' } }, rows)
  },
})
