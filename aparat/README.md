# Aparat

Steruje aparatem telefonu z okrągłego Amazfit Active 2: podgląd na żywo, zdjęcia, filmy i galeria. Telefon może stać kilka metrów dalej z wyłączonym ekranem.

![Podgląd](podglad.png)

Podgląd jest z symulacji na komputerze, zdjęcie i kadr to narysowana scena.

## Start

1. Zainstaluj w telefonie [Pilota 1.4.0](../instalacja/pilot-1.4.0.apk) i włącz przełącznik.
2. Na karcie „Aparat na zegarku” naciśnij „Włącz aparat” i zezwól na aparat i mikrofon.
3. Zeskanuj kod i otwórz Aparat na zegarku.
4. Porównaj kod na zegarku i w Pilocie, potem wybierz Pozwól. Robisz to raz.

![QR](../instalacja/qr-aparat-1.1.0.png)

Teraz możesz zgasić telefon. Android pozwala włączyć aparat w tle tylko z otwartej apki, więc po restarcie telefonu trzeba powtórzyć krok 2.

## Na zegarku

- Duży przycisk robi zdjęcie albo zaczyna i kończy film. W czasie odliczania je odwołuje.
- Stuknięcie w obraz ustawia ostrość w tym miejscu.
- Przesunięcie w górę i w dół zbliża i oddala, w lewo przełącza między zdjęciami a filmem, w prawo zamyka apkę.
- W menu są: tryb, przód i tył, lampa, licznik 3 i 10 sekund, jasność, siatka, galeria i jakość podglądu.
- Zrobione zdjęcie od razu pokazuje się na zegarku.
- W galerii przesunięcie w bok zmienia zdjęcie, stuknięcie przybliża je, żeby sprawdzić ostrość, a kosz usuwa po drugim stuknięciu. Filmy mają tylko obrazek i długość.

## Tryby auto

Druga strona menu. Wybierz tryb, zamknij menu i naciśnij przycisk z okiem. Ten sam przycisk kończy czuwanie.

- **Monitoring**: kamera ochrony. Gdy zobaczy ruch, od razu zaczyna film, a kończy go po wybranym czasie bez ruchu (5, 10, 30 albo 60 sekund). Potem czuwa dalej.
- **Ruch: foto**: robi zdjęcie, gdy coś się poruszy.
- **Klaśnięcia**: dwa klaśnięcia robią zdjęcie, na przykład grupowe. Działa też z licznikiem.
- **Co czas**: zdjęcie co 5, 10, 30 albo 60 sekund.

Na tej samej stronie są: czułość, czas, opóźniony start (żeby zdążyć wyjść z kadru) i seria do 10 zdjęć, która działa też przy zwykłym przycisku.

- Czuwanie trwa, aż je wyłączysz na zegarku albo w powiadomieniu telefonu. Możesz zamknąć apkę na zegarku i odejść.
- Samo kończy się tylko przy 5% baterii bez ładowarki, przy braku miejsca, gdy mikrofon zabierze inna apka (klaśnięcia), po restarcie telefonu i gdy Android zamknie Pilota. Na długo podłącz ładowarkę i wyłącz w Pilocie oszczędzanie baterii.
- Gdy apka na zegarku jest otwarta, ruch oznacza wibrację. Gdy jest zamknięta, telefon pokazuje powiadomienie, a Zepp przekaże je na zegarek, jeśli ma włączone powiadomienia z Pilota.
- Film zaczyna się tuż po wykryciu ruchu, więc nie ma na nim chwili sprzed ruchu. Dłuższe są dzielone co 10 minut.
- Ruch i klaśnięcia rozpoznaje telefon. Obraz i dźwięk nigdzie nie są wysyłane, poza podglądem na zegarek.

## Warto wiedzieć

- Zdjęcia i filmy w pełnej jakości zostają w telefonie, w folderze `DCIM/Pilot`. Na zegarek idą tylko małe podglądy.
- Kamera działa tylko, gdy Aparat na zegarku jest otwarty albo trwa czuwanie. Kilka sekund po wyjściu się zamyka.
- Gdy zegarek straci zasięg, zaczęty film nagrywa się dalej. Można go też zakończyć z powiadomienia w telefonie.
- Zdjęcie i film mają w telefonie dźwięk, a licznik pika i mruga lampą. Tego się nie wyłącza.
- Podgląd jest trochę spóźniony, bo obraz idzie przez Bluetooth.
- Galeria pokazuje tylko to, co zrobiła ta apka.

Obrazki rysuje `narzedzia/ikony.cjs`. Testy: `npm test`

Łączność: [@zeppos/zml](https://github.com/zepp-health/zml) 0.0.38 (Apache-2.0).
