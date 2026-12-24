# Muza i AudioPółka na okrągły Amazfit Active 2

Dwa odtwarzacze MP3, które grają z pamięci zegarka, bez telefonu, także po wyjściu z apki.

![Podgląd](podglad.png)

- **Muza:** piosenki, kolejka, losowo, powtarzanie, głośność.
- **AudioPółka:** książki, zapamiętane miejsce, skoki o 15 i 30 sekund, rozdziały, wyłącznik czasowy.

## Wgrywanie plików

1. Otwórz apkę na zegarku.
2. W Zepp na telefonie otwórz ustawienia tej apki i kliknij **Wybierz plik MP3**.
3. Zostaw ten ekran otwarty, aż wysyłanie się skończy.

Książki są cięte na 5-minutowe części między ramkami MP3, bez ponownego kodowania. Dzięki temu przerwane wysyłanie da się wznowić, a przewijanie jest dokładne.

## Ograniczenia

- Zegarek gra tylko MP3, bez M4A, M4B i FLAC.
- Zepp OS pyta o zgodę na działanie w tle. Bez niej dźwięk gra tylko przy otwartej apce.

## Budowanie

`wspolne` to kod obu apek, a `muza` i `audiopolka` to nazwa, kolory i ikony.

```
sh zloz.sh muza ../../muza-gotowa
cd ../../muza-gotowa
npm install
npx zeus login
npx zeus preview
```

Testy (potrzebny ffmpeg): `node --test test/odtwarzacz.test.js`

Instalacja: [Muza](../instalacja/qr-muza-1.0.0.png), [AudioPółka](../instalacja/qr-audiopolka-1.0.0.png)
