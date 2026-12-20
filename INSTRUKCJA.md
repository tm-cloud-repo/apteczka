# Apteczka: instalacja krok po kroku

Całość składa się z dwóch części:

1. **Arkusz Google + skrypt** (`Code.gs`): przechowuje leki i wysyła przypomnienia e-mail.
2. **Aplikacja na telefon** (folder `leki-app`): skanuje kody i wysyła dane do arkusza.

Skaner w telefonie wymaga adresu HTTPS, dlatego aplikację trzeba wgrać na darmowy hosting (krok B). W plikach aplikacji nie ma żadnych haseł, bo adres skryptu i hasło wpisujesz dopiero w telefonie.

---

## A. Arkusz Google i skrypt (ok. 10 minut, na komputerze)

1. Wejdź na https://sheets.google.com i utwórz **pusty arkusz**. Nazwij go np. "Apteczka".
2. W menu: **Rozszerzenia → Apps Script**.
3. Usuń cały kod z edytora i wklej zawartość pliku **Code.gs**.
4. W pierwszej linii kodu zmień `ZMIEN_MNIE_NA_WLASNE_HASLO` na własne hasło (długie, losowe). To samo hasło wpiszesz w telefonie.
5. Ustaw strefę czasową, żeby przypomnienia przychodziły o 8:00 czasu polskiego: **Ustawienia projektu** (ikona koła zębatego) → **Strefa czasowa** → Europe/Warsaw.
6. Wybierz funkcję **setup** z listy nad edytorem i kliknij **Uruchom**. Google zapyta o uprawnienia (arkusz i wysyłanie e-maili). Zatwierdź. Jeśli pojawi się ostrzeżenie "Ta aplikacja nie jest zweryfikowana", wybierz **Zaawansowane → Przejdź do… (niebezpieczne)**. To Twój własny skrypt.
   Funkcja tworzy zakładki "Leki" i "Baza" oraz codzienny wyzwalacz.
7. **Wdróż → Nowe wdrożenie** → ikona koła zębatego → **Aplikacja internetowa**:
   - Wykonuj jako: **Ja**
   - Kto ma dostęp: **Każdy**
   
   Kliknij Wdróż i **skopiuj adres aplikacji internetowej** (kończy się na `/exec`).
   Dostęp "Każdy" jest potrzebny, żeby aplikacja z telefonu mogła się połączyć. Dane chroni hasło z kroku 4, więc nie udostępniaj adresu ani hasła.

> Gdy kiedyś zmienisz kod skryptu: **Wdróż → Zarządzaj wdrożeniami → ołówek → Wersja: Nowa wersja → Wdróż**. Adres zostaje ten sam.

---

## B. Wgranie aplikacji na hosting (ok. 10 minut)

Najprościej przez GitHub Pages (darmowe):

1. Załóż konto na https://github.com i utwórz nowe repozytorium **publiczne**, np. `apteczka`.
2. **Add file → Upload files** i przeciągnij **zawartość** folderu `leki-app` (pliki: `index.html`, `manifest.webmanifest`, `sw.js`, `icon-192.png`, `icon-512.png`). Zatwierdź przyciskiem **Commit changes**.
3. **Settings → Pages**: Source = **Deploy from a branch**, gałąź **main**, folder **/ (root)**, Save.
4. Po minucie–dwóch aplikacja będzie pod adresem `https://TWOJ-LOGIN.github.io/apteczka/`.

Alternatywa: Netlify (https://app.netlify.com/drop), wystarczy przeciągnąć folder `leki-app`.

---

## C. Telefon (Android)

1. Otwórz adres aplikacji w **Chrome**.
2. Menu (trzy kropki) → **Zainstaluj aplikację** (albo "Dodaj do ekranu głównego").
3. Otwórz aplikację, w ustawieniach (koło zębate) wklej adres `/exec` ze skryptu i hasło. Kliknij **Testuj**: powinno pojawić się "Połączenie działa".
4. Przy pierwszym skanowaniu zezwól na dostęp do aparatu.

---

## D. Jak tego używać

1. **Skanuj kod z opakowania.** Aplikacja czyta kod 2D (data ważności i seria wczytają się same) albo zwykły kod kreskowy.
2. Jeśli lek jest znany z poprzednich skanów, nazwa uzupełni się sama. Jeśli nie, wpisz ją raz, bo aplikacja zapamięta.
3. Wybierz **Zamknięte** (termin = data z opakowania) albo **Otwarte** (podaj datę otwarcia i ważność po otwarciu w dniach z ulotki, np. 28). Termin liczy się wtedy jako **wcześniejsza z dwóch dat**: otwarcie plus podane dni albo data z opakowania.
4. **Zapisz.** Wpis trafia do zakładki "Leki" w arkuszu.
5. Zakładka **Lista** w aplikacji pokazuje leki od najbliższego terminu. Przycisk "Zużyty / wyrzucony" zdejmuje lek z listy i z przypomnień.

**Przypomnienia:** codziennie około 8:00 dostaniesz e-mail (na adres konta Google, bez ustawiania czegokolwiek), gdy lek wejdzie w próg 30 dni, 7 dni albo minie termin. Każdy próg zgłaszany jest raz. Aby dostawać to jako powiadomienie na telefonie, wystarczy mieć włączone powiadomienia w aplikacji Gmail.

---

## E. Ograniczenia, o których warto wiedzieć

- **Kod 2D z datą ważności mają głównie leki na receptę.** Przepisy o zabezpieczeniach (serializacja) nie obejmują leków bez recepty (poza omeprazolem), więc na większości leków OTC jest tylko zwykły kod kreskowy. Aplikacja działa i wtedy, ale datę z pudełka wpisujesz ręcznie (wystarczy np. `12.2027`, aplikacja przyjmie ostatni dzień miesiąca).
- **Nazwę leku wpisujesz raz** dla każdego kodu. Nie znalazłem publicznego interfejsu (API), z którego aplikacja mogłaby sama pobierać nazwy po kodzie. Jeśli masz własną listę (kod GTIN, nazwa), możesz wkleić ją do zakładki "Baza" (kolumny: GTIN, Nazwa, Dni po otwarciu). Kody muszą mieć 14 cyfr, czyli EAN-13 z zerem z przodu.
- **Skanowanie** używa wbudowanej funkcji Chrome na Androidzie. Gdy kod nie chce się wczytać, popraw oświetlenie (jest przycisk latarki) albo wpisz kod ręcznie.
- Zdarza się, że czytnik odczyta kod 2D bez znaków rozdzielających. Wtedy aplikacja pokaże komunikat "Sprawdź datę ważności", więc porównaj ją z pudełkiem.
