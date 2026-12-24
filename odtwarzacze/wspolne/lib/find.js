// Szukanie oryginalnej okładki: Apple, a dla książek w razie czego też
// Google Books i Open Library. Wysyłany jest tylko tytuł i autor.

const LETTERS = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z', é: 'e', ü: 'u', ö: 'o', ä: 'a' }
const words = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^\x00-\x7f]/g, (c) => LETTERS[c] || c)
    .split(/[^a-z0-9\u0400-\u04ff]+/)
    .filter(Boolean)

// "Sherlock 01 - Studium w szkarłacie (audiobook)" -> pełny tytuł i sama końcówka
export function variants(title) {
  const full = String(title)
    .replace(/[([].*?[)\]]/g, ' ')
    .replace(/audiobook|czyta .*$/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const tail = full.split(/ [-–] |: /).pop().replace(/^\d+[.\s]*/, '').trim()
  const bare = full.replace(/(^|\s)\d+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim()
  return [full, tail, bare].filter((x, i, all) => x.length > 1 && all.indexOf(x) === i)
}

const polish = (r) => /polish|polski/i.test(r.name) || /pl/i.test(r.lang || '') || /[ąćęłńśźż]/i.test(r.name + (r.about || ''))

// Lepiej nie dać okładki, niż dać cudzą: muszą się zgadzać wszystkie słowa
// tytułu i choć jedno słowo autora. Z pasujących wygrywa polskie wydanie
// o najkrótszym tytule, a komiks jest na końcu.
export function choose(results, title, author) {
  const want = words(title)
  const who = words(author).filter((w) => w.length > 2)
  let best = null
  for (const r of results) {
    const name = words(r.name)
    const by = words(r.by)
    if (!r.url || !want.length || !want.every((w) => name.indexOf(w) >= 0)) continue
    if (who.length && !who.some((w) => by.indexOf(w) >= 0)) continue
    const cost = name.length + (polish(r) ? 0 : 4) + (r.comic ? 20 : 0)
    if (!best || cost < best.cost) best = { cost, url: r.url }
  }
  return best ? best.url : ''
}

const q = encodeURIComponent
const list = (x) => (Array.isArray(x) ? x : [])

const apple = (media) => ({
  url: (t, a) => 'https://itunes.apple.com/search?country=PL&limit=25&' + media + '&term=' + q((t + ' ' + a).trim()),
  read: (d) =>
    list(d.results).map((r) => ({
      name: r.trackName || r.collectionName,
      by: r.artistName,
      about: r.description,
      comic: /comic|manga/i.test(list(r.genres).join()),
      url: r.artworkUrl100 && r.artworkUrl100.replace(/\/100x100bb\.(jpg|png)$/, '/400x400bb.jpg'),
    })),
})
const google = {
  url: (t, a) => 'https://www.googleapis.com/books/v1/volumes?maxResults=20&q=' + q('intitle:"' + t + '"' + (a ? ' inauthor:"' + a + '"' : '')),
  read: (d) =>
    list(d.items).map(({ volumeInfo: v }) => ({
      name: v.title,
      by: list(v.authors).join(' '),
      lang: v.language,
      comic: /comic/i.test(list(v.categories).join()),
      url: v.imageLinks && v.imageLinks.thumbnail && v.imageLinks.thumbnail.replace('http:', 'https:').replace('&edge=curl', ''),
    })),
}
const openLibrary = {
  url: (t, a) => 'https://openlibrary.org/search.json?limit=20&fields=title,author_name,cover_i&title=' + q(t) + (a ? '&author=' + q(a) : ''),
  read: (d) =>
    list(d.docs).map((r) => ({
      name: r.title,
      by: list(r.author_name).join(' '),
      url: r.cover_i > 0 ? 'https://covers.openlibrary.org/b/id/' + r.cover_i + '-M.jpg' : '',
    })),
}

export async function find(get, kind, title, author) {
  const places = kind === 'books' ? [apple('media=ebook'), google, openLibrary] : [apple('media=music&entity=song')]
  let error
  let answered = false
  for (const p of places) {
    for (const t of variants(title)) {
      try {
        const url = choose(p.read((await get(p.url(t, author || ''))) || {}), t, author)
        answered = true
        if (url) return url
      } catch (e) {
        error = e
        break // ten katalog nie działa, próbujemy następny
      }
    }
  }
  if (!answered && error) throw error
  return ''
}
