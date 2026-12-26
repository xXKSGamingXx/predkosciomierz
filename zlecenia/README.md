# Zlecenia

Apka na okrągłego Amazfit Active 2 do wysyłania poleceń do [Claude Code](https://code.claude.com/docs/en/routines). Dyktujesz albo piszesz na zegarku, zadanie robi się w chmurze, a wynik przychodzi powiadomieniem.

![Podgląd](podglad.png)

Podgląd jest z symulacji na komputerze.

- Dyktowanie i klawiatura są systemowe. Czy dyktowanie działa po polsku, zależy od zegarka i regionu.
- Tekst widać przed wysłaniem i można go poprawić.
- Pod przyciskami są ostatnie i gotowe polecenia. Gotowe zmienia się w ustawieniach apki w Zepp, tam też można pisać z telefonu.
- Obok tarczy: karta skrótu i pełny ekran z tymi samymi przyciskami.

## Połączenie

1. Na [claude.ai/code/routines](https://claude.ai/code/routines) utwórz zadanie. W jego treści napisz, że ma wykonać polecenie z bloku `routine-fire-payload`, inaczej je zignoruje. Dopisz też, że na koniec ma wysłać powiadomienie narzędziem `PushNotification`, bo samo tego nie robi.
2. Edit > Trigger > + > API > Generate token.
3. Adres i token wklej w ustawieniach Zleceń w Zepp.

Potrzebny jest plan Pro lub wyższy, polecenia zużywają jego limit. Jedno zadanie przyjmuje do 30 poleceń na godzinę.

## Powiadomienia na zegarku

Wynik przychodzi powiadomieniem apki Claude na telefon. Żeby było na zegarku, włącz dla niej powiadomienia w Zepp. Działa to też dla zwykłych czatów, które wysyłają powiadomienia.

## Token

- Token zostaje w Zepp na telefonie, zegarek go nie dostaje. Apka wysyła go tylko do `api.anthropic.com`.
- Pozwala tylko uruchomić to jedno zadanie, niczego nie odczyta. Kto go ma, może jednak wysyłać polecenia, więc nikomu go nie dawaj. Nowy token unieważnia stary.
- Interfejs jest eksperymentalny i może się zmienić.

## Instalacja

Kod QR: [qr-zlecenia-1.0.1.png](../instalacja/qr-zlecenia-1.0.1.png), wgranie jak w [głównym opisie](../README.md#wgranie-samym-telefonem).

Testy: `npm test`. Obrazki rysuje `narzedzia/ikony.cjs`.
