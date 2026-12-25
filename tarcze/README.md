# Cztery tarcze na czarnym tle

Własne projekty na okrągłego Amazfit Active 2 (466 x 466). Na dole wersje na zawsze włączony ekran.

![Podgląd](podglad.png)

| Tarcza | Co pokazuje | Kod QR |
|---|---|---|
| **Frak** | wskazówki, mały sekundnik, dzień miesiąca | [qr-tarcza-frak-1.0.0.png](../instalacja/qr-tarcza-frak-1.0.0.png) |
| **Nów** | wskazówki, rzymskie cyfry, faza Księżyca, data | [qr-tarcza-now-1.0.0.png](../instalacja/qr-tarcza-now-1.0.0.png) |
| **Gabinet** | wskazówki i godzina cyframi, bateria, kroki, data | [qr-tarcza-gabinet-1.0.0.png](../instalacja/qr-tarcza-gabinet-1.0.0.png) |
| **Linia** | godzina dużymi cyframi, sekundy na obwodzie, bateria, kroki, data | [qr-tarcza-linia-1.0.0.png](../instalacja/qr-tarcza-linia-1.0.0.png) |

- Mała wskazówka kroków pokazuje, ile zostało do dziennego celu.
- Format 12 lub 24 godziny bierze się z ustawień zegarka.
- Podgląd jest z symulacji na komputerze.

Wgranie jak w [głównym opisie](../README.md#wgranie-samym-telefonem).

## Budowanie

Każda tarcza to osobny projekt Zepp OS, wspólny kod jest w `wspolne/tarcza.js`. Obrazki rysuje `narzedzia/rysuj.cjs` (potrzebne `playwright`, `@fontsource/bodoni-moda`, `@fontsource/jost` i `@fontsource/barlow-semi-condensed`). Kroje są na licencji SIL OFL 1.1.
