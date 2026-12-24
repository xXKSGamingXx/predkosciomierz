# Klima na zegarek

Sterowanie klimatyzacją Gree z okrągłego Amazfit Active 2 przez własny serwer Klima (`/api/state`, `/api/devices/<mac>`).

![Podgląd](podglad.png)

- lista klim z temperaturą w pokoju, włączanie jednym dotknięciem, wyłączenie wszystkich
- temperatura, tryb, nawiew, cichy, turbo, wahanie, ekran klimy

## Jak to się łączy

Zegarek > Bluetooth > Zepp w telefonie > sieć telefonu > serwer.

- w domu: telefon w domowym Wi-Fi
- poza domem: telefon z włączonym OpenVPN, który obejmuje cały telefon (np. OpenVPN Connect)
- zapasowo: otwarta na telefonie apka Klima, przez jej własny VPN (`127.0.0.1:38221`)

Adres serwera wpisuje się raz na zegarku. Bez portu przyjmowany jest 3002. Adresu nie ma w kodzie ani w paczce.

## Instalacja

Zepp > Developer Mode > + > Scan i ten kod:

![QR](../instalacja/qr-klima-1.0.0.png)

## Kod

`page/` ekrany, `lib/klima.js` logika, `app-side/` część działająca w Zepp na telefonie. Testy: `npm test`.
Łączność: [@zeppos/zml](https://github.com/zepp-health/zml) 0.0.38 (Apache-2.0).
