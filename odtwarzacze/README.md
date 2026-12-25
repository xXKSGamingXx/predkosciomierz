# Muza i AudioPółka na okrągły Amazfit Active 2

Piloty do apek Muza i AudioPółka na telefonie. Nagrania zostają w telefonie i tam grają, a zegarek pokazuje bibliotekę z okładkami i nimi steruje.

![Podgląd](podglad.png)

- **Biblioteka:** te same działy co w telefonie, dotknięcie włącza książkę albo piosenkę.
- **Muza:** następny i poprzedni utwór, losowo, powtarzanie, kolejka, głośność.
- **AudioPółka:** skoki o 10 sekund i o minutę, rozdziały, wyłącznik czasowy, głośność, postęp książek.

## Obok tarczy

- **Pełny ekran**, przesunięcie w lewo od tarczy. Na zegarku: Ustawienia > Preferencje > Widget > ikona dodawania.
- **Karta**, przesunięcie w prawo od tarczy. Na samym dole tego ekranu ikona ustawień i dodanie karty.

Gdy zegarek ma tam łączność z telefonem, przyciski działają na miejscu. Gdy nie, przycisk otwiera apkę i ona wykonuje polecenie.

![Ekrany przy tarczy](widgety.png)

## Jak to się łączy

```
zegarek  >  Zepp na telefonie  >  Pilot  >  Muza / AudioPółka
```

[Pilot](../pilot) to mała apka na Androida. Łączy się z odtwarzaczami tak samo jak Android Auto, więc nie trzeba w nich nic zmieniać.

1. Zainstaluj [Pilota](../instalacja/pilot-1.2.0.apk), włącz przełącznik i pozwól na baterię bez ograniczeń.
2. Wgraj na zegarek [Muzę](../instalacja/qr-muza-2.1.0.png) i [AudioPółkę](../instalacja/qr-audiopolka-2.1.0.png).

Gdy coś nie działa, w Zepp w ustawieniach apki jest przycisk **Sprawdź**.

Na zegarku zapisują się tylko małe okładki, najwyżej 120 na apkę.

## Budowanie

`wspolne` to kod obu apek, a `muza` i `audiopolka` to nazwa, kolory i ikony.

```
sh zloz.sh muza ../../muza-gotowa
cd ../../muza-gotowa
npm install
npx zeus login
npx zeus preview
```

Testy: `node --test test/pilot.test.js`

Czcionka [Montserrat](https://github.com/JulietaUla/Montserrat) (OFL).
