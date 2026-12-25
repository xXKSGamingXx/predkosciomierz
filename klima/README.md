# Klima na zegarek

Sterowanie klimatyzacją Gree z okrągłego Amazfit Active 2 przez własny serwer Klima (`/api/state`, `/api/devices/<mac>`).

![Podgląd](podglad.png)

- lista klim z temperaturą w pokoju, włączanie jednym dotknięciem, wyłączenie wszystkich
- kółko podczas łączenia, potem kropka: zielona działa, mrugająca łączy ponownie, pomarańczowa brak połączenia
- temperatura, tryb, nawiew, cichy, turbo, wahanie, ekran klimy

![Łączenie](laczenie.png)

## Obok tarczy

- **Pełny ekran**, przesunięcie w lewo od tarczy. Na zegarku: Ustawienia > Preferencje > Widget > ikona dodawania.
- **Karta**, przesunięcie w prawo od tarczy. Na samym dole tego ekranu ikona ustawień i dodanie karty.

Gdy zegarek ma tam łączność z telefonem, przyciski działają na miejscu. Gdy nie, przycisk otwiera apkę i ona wykonuje polecenie.

![Ekrany przy tarczy](widgety.png)

## Jak to się łączy

Zegarek > Bluetooth > Zepp w telefonie > sieć telefonu > serwer.

- z [Pilotem](../pilot) w telefonie: sam sprawdza, czy jesteś w domu. Poza domem łączy się przez OpenVPN na czas korzystania z Klimy i rozłącza po wyjściu. Na zegarku widać dopisek „dom” albo „VPN”.
- bez Pilota: telefon w domowym Wi-Fi albo z włączonym OpenVPN, który obejmuje cały telefon (np. OpenVPN Connect)
- albo działająca na telefonie apka Klima, przez jej własny VPN (`127.0.0.1:38221`)

Adres serwera wpisuje się raz na zegarku. Bez portu przyjmowany jest 3002. Adresu nie ma w kodzie ani w paczce.

## Instalacja

Zepp > Developer Mode > + > Scan i ten kod:

![QR](../instalacja/qr-klima-1.3.0.png)

## Kod

`page/` ekrany, `secondary-widget/` i `app-widget/` ekrany przy tarczy, `lib/klima.js` logika, `app-side/` część działająca w Zepp na telefonie. Testy: `npm test`.
Łączność: [@zeppos/zml](https://github.com/zepp-health/zml) 0.0.38 (Apache-2.0).
