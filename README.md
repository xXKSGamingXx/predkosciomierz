# Prędkościomierz na okrągły Amazfit Active 2

Prędkość i maksymalna prędkość z GPS, w stylu apek Zepp OS. Są dwie części:

| | Prędkościomierz (apka) | Prędkość i max (strona w Treningu) |
|---|---|---|
| Start | jednym przyciskiem | razem z treningiem |
| Po wyjściu | przestaje mierzyć | **liczy dalej** |
| Skąd prędkość | liczona z pozycji GPS | gotowa z systemu |

Zepp OS nie daje GPS zwykłym apkom w tle, dlatego liczenie po wyjściu działa tylko przez Trening.

![Podgląd](podglad.png)

## Wgranie samym telefonem

1. W apce Zepp: Profil > Ustawienia > O aplikacji, kliknij 7 razy w ikonę Zepp.
2. Zapisz kod QR w galerii.
3. Wejdź na stronę zegarka w Zepp > Developer Mode > + > Scan i wybierz kod z galerii.

Ekran 466 x 466. Paczki testowe mają wpisaną ważność 48 godzin, potem trzeba zbudować nowe.

**Strona w Treningu**

![QR Trening](instalacja/qr-trening-1.0.0.png)

**Apka**

![QR apka](instalacja/qr-apka-1.1.0.png)

## Włączenie strony w Treningu

1. Na zegarku otwórz Trening i wybierz np. jazdę na rowerze.
2. Na ekranie przygotowania przesuń w górę: Więcej > Strona danych > Dodaj stronę > Rozszerzenie treningu.
3. Zaznacz "Prędkość i max". Robisz to raz dla każdego rodzaju treningu.
4. Zacznij trening i przesuwaj góra/dół, aż trafisz na tę stronę.

## Budowanie z komputera

Potrzebny [Node.js](https://nodejs.org) i konto Zepp. Apka jest w głównym folderze, strona do Treningu w `rozszerzenie`.

```
npm install
npx zeus login
npx zeus preview
```

Testy: `npm test`

Czcionka cyfr to Zepp OS Number Condensed z [materiałów Zepp dla twórców](https://docs.zepp.com/docs/designs/download/).

## Klima

W folderze [klima](klima) jest osobna apka do sterowania klimatyzacją.

## Aparat

W folderze [aparat](aparat) jest apka, która steruje aparatem telefonu: podgląd, zdjęcia, filmy, galeria i monitoring, który nagrywa po wykryciu ruchu. Działa też przy wyłączonym ekranie telefonu.

## Ekran telefonu na zegarku

W folderze [ekran](ekran) jest apka, która pokazuje na zegarku ekran telefonu na żywo i steruje filmem.

## Zlecenia

W folderze [zlecenia](zlecenia) jest apka do wysyłania poleceń do Claude Code głosem albo z klawiatury zegarka.

## Tarcza

W folderze [tarcza](tarcza) jest klasyczna tarcza ze wskazówkami i godziną cyframi w małym kółku.

W folderze [tarcze](tarcze) są cztery własne projekty na czarnym tle: Frak, Nów, Gabinet i Linia.

## Muza i AudioPółka

W folderze [odtwarzacze](odtwarzacze) są piloty do obu apek na telefonie, a w [pilot](pilot) apka na Androida, która je łączy.
