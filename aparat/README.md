# Aparat

Steruje aparatem telefonu z okrągłego Amazfit Active 2: podgląd na żywo, zdjęcia, filmy i galeria. Telefon może stać kilka metrów dalej z wyłączonym ekranem.

![Podgląd](podglad.png)

Podgląd jest z symulacji na komputerze, zdjęcie i kadr to narysowana scena.

## Start

1. Zainstaluj w telefonie [Pilota 1.3.0](../instalacja/pilot-1.3.0.apk) i włącz przełącznik.
2. Na karcie „Aparat na zegarku” naciśnij „Włącz aparat” i zezwól na aparat i mikrofon.
3. Zeskanuj kod i otwórz Aparat na zegarku.
4. Porównaj kod na zegarku i w Pilocie, potem wybierz Pozwól. Robisz to raz.

![QR](../instalacja/qr-aparat-1.0.0.png)

Teraz możesz zgasić telefon. Android pozwala włączyć aparat w tle tylko z otwartej apki, więc po restarcie telefonu trzeba powtórzyć krok 2.

## Na zegarku

- Duży przycisk robi zdjęcie albo zaczyna i kończy film. W czasie odliczania je odwołuje.
- Stuknięcie w obraz ustawia ostrość w tym miejscu.
- Przesunięcie w górę i w dół zbliża i oddala, w lewo przełącza między zdjęciami a filmem, w prawo zamyka apkę.
- W menu są: tryb, przód i tył, lampa, licznik 3 i 10 sekund, jasność, siatka, galeria i jakość podglądu.
- Zrobione zdjęcie od razu pokazuje się na zegarku.
- W galerii przesunięcie w bok zmienia zdjęcie, stuknięcie przybliża je, żeby sprawdzić ostrość, a kosz usuwa po drugim stuknięciu. Filmy mają tylko obrazek i długość.

## Warto wiedzieć

- Zdjęcia i filmy w pełnej jakości zostają w telefonie, w folderze `DCIM/Pilot`. Na zegarek idą tylko małe podglądy.
- Kamera działa tylko, gdy Aparat na zegarku jest otwarty. Kilka sekund po wyjściu się zamyka.
- Gdy zegarek straci zasięg, zaczęty film nagrywa się dalej. Można go też zakończyć z powiadomienia w telefonie.
- Zdjęcie i film mają w telefonie dźwięk, a licznik pika i mruga lampą. Tego się nie wyłącza.
- Podgląd jest trochę spóźniony, bo obraz idzie przez Bluetooth.
- Galeria pokazuje tylko to, co zrobiła ta apka.

Obrazki rysuje `narzedzia/ikony.cjs`. Testy: `npm test`

Łączność: [@zeppos/zml](https://github.com/zepp-health/zml) 0.0.38 (Apache-2.0).
