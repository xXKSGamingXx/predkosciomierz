# Prędkościomierz na Amazfit Active 2

Pokazuje prędkość z GPS i maksymalną od wciśnięcia startu. Działa na wersji okrągłej i kwadratowej.

![Podgląd](podglad.png)

## Wgranie samym telefonem

1. W apce Zepp: Profil > Ustawienia > O aplikacji, kliknij 7 razy w ikonę Zepp.
2. Wejdź na stronę zegarka w Zepp, otwórz tryb dewelopera i wybierz skanowanie.
3. Otwórz tę stronę na innym ekranie i zeskanuj kod.

Kod jest na okrągły Active 2 (466 x 466). Paczka testowa ma w sobie ważność 48 godzin, potem trzeba zbudować nową. Na kwadratowy wgraj z komputera.

![QR okrągły](instalacja/qr-okragly-preview.png)

## Wgranie z komputera

Potrzebny [Node.js](https://nodejs.org) i konto Zepp. W tym folderze:

```
npm install
npx zeus login
npx zeus preview
```

Potem zeskanuj kod QR z terminala tak samo jak wyżej.

## Jak używać

- Poczekaj na zielonego satelitę, najlepiej pod gołym niebem.
- Zielony przycisk zaczyna rejestrowanie i zeruje max. Czerwony kończy, wynik zostaje na ekranie.
- Słońce / księżyc zmienia motyw (widać, gdy nie rejestrujesz).
- Apka musi być otwarta. System nie daje GPS w tle, więc w trakcie rejestrowania ekran świeci cały czas i bateria schodzi szybciej.

## Testy

```
npm test
```
