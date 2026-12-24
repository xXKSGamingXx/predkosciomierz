# Pilot

Apka na Androida 8 i nowszy, przez którą zegarek steruje Muzą i AudioPółką oraz [pokazuje ekran telefonu](../ekran). Pobierz: [pilot-1.1.0.apk](../instalacja/pilot-1.1.0.apk)

- Z odtwarzaczami łączy się przez [Media3](https://developer.android.com/media/media3) (Apache 2.0), tak jak Android Auto.
- Na pytania z Zepp odpowiada pod `127.0.0.1:38222`, czyli tylko w obrębie telefonu. Strony otwarte w przeglądarce nie mogą go użyć, inne apki na telefonie mogą sterować odtwarzaniem.
- Podgląd ekranu i dotyk działają dopiero po sparowaniu: ten sam kod na zegarku i w telefonie, potem Pozwól. Inne apki bez klucza dostają odmowę.
- Podgląd rusza tylko po zgodzie w systemowym oknie Androida. Usługa dostępności służy do dotykania i blokady w kieszeni, nie czyta treści ekranu.
- Nic nie wysyła do internetu. Pobiera tylko okładki, jeśli odtwarzacz podał ich adres.

Pytanie to `POST /zegarek` z JSON-em, np. `{"app":"muza","do":"graj"}`. Lista poleceń jest w `Players.java`, a tych od ekranu w `Remote.java`.

## Budowanie

Potrzebny JDK 17 lub nowszy, Gradle 8.13 lub nowszy i Android SDK 36.

```
gradle :app:assembleRelease
```

Klucz do podpisu podaje się w zmiennych `PILOT_KEY` i `PILOT_PASS`. Bez nich apka ma podpis testowy.
