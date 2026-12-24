# Pilot

Apka na Androida 8 i nowszy, przez którą zegarek steruje Muzą i AudioPółką. Pobierz: [pilot-1.0.0.apk](../instalacja/pilot-1.0.0.apk)

- Z odtwarzaczami łączy się przez [Media3](https://developer.android.com/media/media3) (Apache 2.0), tak jak Android Auto.
- Na pytania z Zepp odpowiada pod `127.0.0.1:38222`, czyli tylko w obrębie telefonu. Strony otwarte w przeglądarce nie mogą go użyć, inne apki na telefonie mogą sterować odtwarzaniem.
- Nic nie wysyła do internetu. Pobiera tylko okładki, jeśli odtwarzacz podał ich adres.

Pytanie to `POST /zegarek` z JSON-em, np. `{"app":"muza","do":"graj"}`. Lista poleceń jest w `Players.java`.

## Budowanie

Potrzebny JDK 17 lub nowszy, Gradle 8.13 lub nowszy i Android SDK 36.

```
gradle :app:assembleRelease
```

Klucz do podpisu podaje się w zmiennych `PILOT_KEY` i `PILOT_PASS`. Bez nich apka ma podpis testowy.
