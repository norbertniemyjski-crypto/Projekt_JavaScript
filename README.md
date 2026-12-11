# ZagrajmyBIA

Serwis do organizacji gier i wydarzeń sportowych w Białymstoku i okolicach.
Ułatwia umawianie się na wspólne rozgrywki (piłka nożna, koszykówka, siatkówka, tenis, piłka ręczna),
pomaga skompletować skład i znaleźć partnerów do gry.

## Technologie

- **Backend:** Node.js, Express, SQLite (`sqlite3`), JWT (`jsonwebtoken`), `bcryptjs`, Swagger
  (kod w ES Modules: `import` / `export`, w `package.json` ustawione `"type": "module"`)
- **Frontend:** Vue 3 (Composition API, `<script setup>`), Vue Router, Vite, Leaflet (mapa)

## Uruchomienie

Wymagany Node.js 18 lub nowszy. Potrzebne są dwa terminale.

**1. Backend**

```bash
cd backend
npm install
cp .env.example .env      # w Windows: copy .env.example .env, potem uzupełnij JWT_SECRET
npm run seed              # przykładowi użytkownicy i wydarzenia (raz)
npm start
```

**2. Frontend**

```bash
cd frontend
npm install
npm run dev
```

- Aplikacja: http://localhost:5173 (Vite przekazuje zapytania `/api` do backendu)
- API: http://localhost:3000/api/events
- Dokumentacja Swagger: http://localhost:3000/api-docs

Konta z danych przykładowych (hasło `haslo1234`): `jan@test.pl`, `anna@test.pl`, `piotr@test.pl`.

Wersja produkcyjna: `npm run build` w folderze `frontend` tworzy `frontend/dist`, który backend
serwuje pod http://localhost:3000.

Sekret JWT do pliku `.env` wygenerujesz poleceniem:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Mapa korzysta z OpenStreetMap, więc do jej wyświetlenia potrzebny jest internet.

## Struktura projektu

```
backend/
  server.js             konfiguracja Express, Swagger, obsługa błędów
  db.js                 połączenie z SQLite i tworzenie tabel
  swagger.js            dokumentacja API (OpenAPI 3)
  seed.js               dane przykładowe (npm run seed)
  middleware/auth.js    weryfikacja tokena JWT
  routes/auth.js        /api/auth
  routes/events.js      /api/events
  utils/eventUtils.js   walidacja i logika biznesowa wydarzeń
  tests/api.test.js     testy API (npm test)
frontend/
  index.html, vite.config.js
  src/
    main.js             utworzenie aplikacji Vue, router, sprawdzenie zalogowania
    App.vue             główny komponent: nagłówek + <router-view>
    router/index.js     trasy i navigation guard
    composables/
      useAuth.js        logowanie, rejestracja, wylogowanie, profil
      useEvents.js      zapytania do /api/events (lista, CRUD, zapisy)
    utils/
      api.js            fetch z tokenem JWT i obsługą błędów
      format.js         stałe (dyscypliny, poziomy) i formatowanie dat
    components/
      AppHeader.vue     logo, wyszukiwarka, profil, „Stwórz wydarzenie”
      FilterBar.vue     dyscypliny, poziom, sortowanie, wolne miejsca, dzień
      EventCard.vue     karta wydarzenia z przyciskami Dołącz/Rezygnuj/Więcej
      EventMap.vue      mapa Białegostoku z punktami wydarzeń
      LocationPicker.vue  wybór miejsca na mapie (v-model)
      ParticipantList.vue lista zapisanych graczy
      CalendarMonth.vue kalendarz w profilu
      AppAlert.vue      komunikaty (slot)
    views/
      HomeView.vue      lista + mapa + filtry
      EventDetailsView.vue  szczegóły, uczestnicy, zapisy, usuwanie
      EventFormView.vue dodawanie i edycja ogłoszenia
      LoginView.vue, RegisterView.vue
      ProfileView.vue   kalendarz i listy meczów użytkownika
      NotFoundView.vue
```

## Widoki i nawigacja

| Adres | Widok | Dostęp |
|---|---|---|
| `/` | lista meczów z filtrami i mapą | wszyscy |
| `/events/:id` | szczegóły meczu | wszyscy |
| `/events/new` | nowe ogłoszenie | zalogowani |
| `/events/:id/edit` | edycja ogłoszenia | autor |
| `/login`, `/register` | logowanie, rejestracja | wszyscy |
| `/profile` | profil z kalendarzem | zalogowani |

Filtry są zapisywane w adresie (np. `/?sport=Tenis&sort=free`), więc działa przycisk Wstecz
i można wysłać komuś link do przefiltrowanej listy.

## Funkcje

1. Rejestracja i logowanie (token JWT w `localStorage`, wysyłany w nagłówku `Authorization`).
2. Lista meczów z wyszukiwarką, filtrami (dyscyplina, poziom, dzień, wolne miejsca) i sortowaniem.
3. Mapa Białegostoku z punktami meczów; kliknięcie karty pokazuje punkt na mapie.
4. Szczegóły meczu z listą uczestników i licznikiem wolnych miejsc odświeżanym co 5 s.
5. Dołączanie i rezygnacja jednym kliknięciem.
6. Dodawanie, edycja i usuwanie ogłoszeń (tylko autor), z wyborem miejsca na mapie.
7. Walidacja formularzy w przeglądarce i wyświetlanie błędów zwróconych przez API.
8. Stany ładowania i komunikaty o błędach.
9. Profil z kalendarzem oraz listami meczów zorganizowanych i tych, do których użytkownik dołączył.

## REST API

| Metoda | Ścieżka | Opis | Dostęp |
|---|---|---|---|
| POST | /api/auth/register | rejestracja | publiczny |
| POST | /api/auth/login | logowanie, zwraca token JWT | publiczny |
| GET | /api/auth/me | dane zalogowanego + jego mecze | zalogowany |
| GET | /api/events | lista z wyszukiwaniem, filtrowaniem i sortowaniem | publiczny |
| GET | /api/events/:id | szczegóły z listą uczestników | publiczny |
| POST | /api/events | dodanie ogłoszenia | zalogowany |
| PUT | /api/events/:id | edycja | autor |
| DELETE | /api/events/:id | usunięcie | autor |
| GET | /api/events/:id/participants | lista uczestników | publiczny |
| POST | /api/events/:id/join | zapis na mecz | zalogowany |
| DELETE | /api/events/:id/leave | rezygnacja | zalogowany |

Szczegóły (parametry, walidacja, kody odpowiedzi) w Swaggerze: http://localhost:3000/api-docs

## Testy

```bash
cd backend
npm test
```

37 testów najważniejszych przypadków użycia API. Testy uruchamiają serwer na porcie 3999
z tymczasową bazą, więc nie zmieniają danych w `database.sqlite`.
