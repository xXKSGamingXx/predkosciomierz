# Ekran

Ekran telefonu na okrągłym Amazfit Active 2, na żywo, ze sterowaniem filmem. Telefon może być w kieszeni.

![Podgląd](podglad.png)

Podgląd jest z symulacji na komputerze z wirtualnym telefonem.

## Jak to działa

Zepp OS nie ma odtwarzacza wideo, ale szybko podmienia obrazki.

1. [Pilot](../pilot) w telefonie robi z ekranu małe obrazki w formacie, który zegarek rysuje bez przeróbek.
2. Zepp wysyła je na zegarek w paczkach po kilka.
3. Zegarek pokazuje je po kolei, w takich odstępach, w jakich powstały.
4. Stuknięcia i przesunięcia wracają tą samą drogą do Pilota.

Przy 145 KB/s zmierzonych na zegarku wychodzi około 5 klatek na sekundę. Obraz jest spóźniony względem dźwięku o 1 do 2 sekund. Dźwięk gra z telefonu albo ze słuchawek.

## Start

1. Zainstaluj w telefonie [Pilota 1.1.1](../instalacja/pilot-1.1.1.apk) i włącz przełącznik.
2. W Pilocie włącz „Kieszeń i sterowanie” i podgląd ekranu.
3. Zeskanuj kod i otwórz Ekran na zegarku.
4. Porównaj kod na zegarku i w Pilocie, potem wybierz Pozwól. Robisz to raz.

![QR](../instalacja/qr-ekran-1.0.0.png)

## Na zegarku

- Stuknięcie w obraz to pauza, przesunięcie w górę następny film, w dół poprzedni. Przesunięcie w prawo zamyka apkę.
- Pełny dotyk, jak na telefonie, i przycisk wstecz ma tylko [wariant Pilota z dotykiem](../pilot#wariant-z-dotykiem).
- W menu są głośność, wstecz, YouTube, pulpit, tryb kieszeni, kadr i ostrość.
- Tryb kieszeni przyciemnia telefon i blokuje przypadkowe dotknięcia. Odblokowuje go przytrzymanie dwoma palcami. Paski systemowe na górze i dole ekranu mogą dalej reagować.

Telefon musi mieć włączony ekran. Zablokowanie go kończy podgląd na nowszych Androidach. Filmy z ochroną przed kopiowaniem i ekrany banków będą czarne.

Łączność: [@zeppos/zml](https://github.com/zepp-health/zml) 0.0.38 (Apache-2.0).
