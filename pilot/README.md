# Pilot

Apka na Androida 8 i nowszy, przez którą zegarek steruje Muzą i AudioPółką, [klimatyzacją](../klima) i [aparatem](../aparat) oraz pokazuje [ekran telefonu](../ekran). Pobierz: [pilot-1.4.4.apk](../instalacja/pilot-1.4.4.apk)

- Z odtwarzaczami łączy się przez [Media3](https://developer.android.com/media/media3) (Apache 2.0), tak jak Android Auto.
- Na pytania z Zepp odpowiada pod `127.0.0.1:38222`, czyli tylko w obrębie telefonu. Strony otwarte w przeglądarce nie mogą go użyć, inne apki na telefonie mogą sterować odtwarzaniem.
- Podgląd ekranu, sterowanie nim i aparat działają dopiero po sparowaniu: ten sam kod na zegarku i w telefonie, potem Pozwól. Ekran i aparat paruje się osobno. Inne apki bez klucza dostają odmowę.
- Podgląd rusza tylko po zgodzie w systemowym oknie Androida.
- Do internetu łączy się w dwóch przypadkach: po okładki, jeśli odtwarzacz podał ich adres, i z Twoim serwerem OpenVPN, jeśli ustawisz Klimę.

## Aparat

„Włącz aparat” uruchamia usługę z powiadomieniem, dzięki której kamera działa też przy wyłączonym ekranie. Sama kamera (przez [CameraX](https://developer.android.com/media/camera/camerax), Apache 2.0) otwiera się dopiero, gdy na zegarku otwarty jest Aparat. Zdjęcia i filmy trafiają do `DCIM/Pilot`. Bez zgody na mikrofon filmy są nieme.

Niektóre telefony nie otwierają kamery w układzie CameraX do nagrywania. Wtedy film w 720p składa `Film.java`: bierze klatki podglądu i dźwięk z mikrofonu.

Czuwanie (`Auto.java`) trzyma kamerę otwartą, aż ktoś je wyłączy. Ruch wykrywa `Motion.java`, klaśnięcia `Claps.java`. Próby obu bez telefonu: `proby/uruchom.sh`

## Klima poza domem

Gdy na zegarku otwiera się Klima, Pilot sprawdza, czy serwer Klima odpowiada wprost, czyli czy telefon jest w domu. Jeśli nie, łączy się z domem przez OpenVPN. Rozłącza się po wyjściu z Klimy, a gdy wiadomość o wyjściu nie dotrze, po 30 sekundach ciszy.

- Ustawia się to raz, na karcie „Klima poza domem”: plik `.ovpn`, login, hasło i adres serwera w domu.
- Klient OpenVPN jest w samej apce (`OpenVpn.java`), więc nie ma systemowego VPN-a ani jego ikony. Tunelem idą tylko pytania do serwera Klima, reszta telefonu działa jak zwykle.
- Obsługuje: UDP, TUN, `tls-auth`, login i hasło, AES-GCM. Nie obsługuje: TCP, TAP, `tls-crypt`, certyfikatu użytkownika.
- Profil, login i hasło leżą w prywatnych danych apki, zaszyfrowane kluczem z Android Keystore.
- Po odrzuconym haśle nie próbuje dalej, dopóki go nie poprawisz.
- Pilot łączy się tylko z adresem wpisanym w telefonie. Inna apka na tym samym telefonie mogłaby przez niego sterować klimą, ale nie dostanie się do reszty sieci.

Pytanie to `POST /zegarek` z JSON-em, np. `{"app":"muza","do":"graj"}`. Lista poleceń jest w `Players.java`, tych od ekranu w `Remote.java`, od aparatu w `CameraService.java`, a od klimy w `Klima.java`.

## Wariant z dotykiem

Dotykanie telefonu z zegarka wymaga usługi dostępności. Google Play Protect [blokuje instalację](https://developers.google.com/android/play-protect/warning-dev-guidance) takich apek pobranych z internetu, dlatego gotowa paczka jej nie ma. Wariant `dotyk` można zbudować samemu. Usługa tylko wykonuje gesty, nie czyta treści ekranu.

## Budowanie

Potrzebny JDK 17 lub nowszy, Gradle 8.13 lub nowszy i Android SDK 36.

```
gradle :app:assembleZwyklyRelease   # albo :app:assembleDotykRelease
```

Klucz do podpisu podaje się w zmiennych `PILOT_KEY` i `PILOT_PASS`. Bez nich apka ma podpis testowy.
