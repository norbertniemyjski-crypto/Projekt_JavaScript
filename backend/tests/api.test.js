// Testy najważniejszych przypadków użycia API
// Uruchomienie: npm test
//
// Testy same uruchamiają serwer na osobnym porcie i z osobną, tymczasową bazą,
// więc nie ruszają Twojej bazy database.sqlite.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import sqlite3 from 'sqlite3';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = 3999;
const BASE = `http://localhost:${PORT}`;
const DB_PATH = path.join(os.tmpdir(), 'zagrajmybia-test.sqlite');

let server;

// ---------- funkcje pomocnicze ----------

// Wysyła zapytanie do API i zwraca { status, body }
async function api(method, url, body, token) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;

  const response = await fetch(BASE + url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

// Data za podaną liczbę godzin (ujemna = w przeszłości)
function hoursFromNow(hours) {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

// Poprawne dane wydarzenia; w testach nadpisujemy tylko to, co chcemy sprawdzić
function eventData(changes = {}) {
  return {
    title: 'Mecz testowy',
    sport_type: 'Piłka nożna',
    date_time: hoursFromNow(48),
    location_name: 'Orlik, ul. Wiejska 45A',
    latitude: 53.117,
    longitude: 23.146,
    max_players: 3,
    skill_level: 'Dowolny',
    description: 'Opis',
    ...changes
  };
}

// Rejestruje i loguje użytkownika, zwraca { id, token }
async function createUser(name) {
  const email = `${name}@test.pl`;
  const reg = await api('POST', '/api/auth/register', { username: name, email, password: 'haslo1234' });
  const login = await api('POST', '/api/auth/login', { email, password: 'haslo1234' });
  return { id: reg.body.user.id, token: login.body.token };
}

// ---------- uruchomienie i zatrzymanie serwera ----------

before(async () => {
  fs.rmSync(DB_PATH, { force: true });

  server = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), DB_PATH, JWT_SECRET: 'sekret-tylko-do-testow' }
  });

  // czekamy, aż serwer wystartuje i utworzy tabele
  await new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error('Serwer nie wystartował:\n' + output)), 10000);
    const onData = (data) => {
      output += data.toString();
      if (output.includes('Aplikacja:') && output.includes('Tabele')) {
        clearTimeout(timer);
        resolve();
      }
    };
    server.stdout.on('data', onData);
    server.stderr.on('data', onData);
  });
});

after(async () => {
  server.kill();
  // czekamy, aż serwer naprawdę się zamknie - na Windowsie nie da się
  // usunąć pliku bazy, który jest jeszcze otwarty przez serwer
  await new Promise((resolve) => server.once('exit', resolve));
  fs.rmSync(DB_PATH, { force: true });
});

// ---------- TESTY ----------

describe('Rejestracja i logowanie', () => {
  it('rejestruje nowe konto (201) i nie zwraca hasła', async () => {
    const res = await api('POST', '/api/auth/register', { username: 'ania', email: 'ania@test.pl', password: 'haslo1234' });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.user.email, 'ania@test.pl');
    assert.ok(!JSON.stringify(res.body).includes('password'));
  });

  it('odrzuca zajęty e-mail (409)', async () => {
    const res = await api('POST', '/api/auth/register', { username: 'ania2', email: 'ANIA@test.pl', password: 'haslo1234' });
    assert.strictEqual(res.status, 409);
  });

  it('odrzuca błędne dane i zwraca listę błędów (400)', async () => {
    const res = await api('POST', '/api/auth/register', { username: 'a', email: 'zly-email', password: '123' });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.errors.length, 3);
  });

  it('loguje i zwraca token (200)', async () => {
    const res = await api('POST', '/api/auth/login', { email: 'ania@test.pl', password: 'haslo1234' });
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.token);
  });

  it('odrzuca złe hasło (401)', async () => {
    const res = await api('POST', '/api/auth/login', { email: 'ania@test.pl', password: 'zlehaslo1' });
    assert.strictEqual(res.status, 401);
  });

  it('GET /me bez tokena zwraca 401', async () => {
    const res = await api('GET', '/api/auth/me');
    assert.strictEqual(res.status, 401);
  });

  it('GET /me z podrobionym tokenem zwraca 401', async () => {
    const res = await api('GET', '/api/auth/me', undefined, 'to.nie.jest.token');
    assert.strictEqual(res.status, 401);
  });
});

describe('Ogłoszenia', () => {
  let jan, ola, eventId;

  before(async () => {
    jan = await createUser('jan');
    ola = await createUser('ola');
  });

  it('bez logowania nie można dodać ogłoszenia (401)', async () => {
    const res = await api('POST', '/api/events', eventData());
    assert.strictEqual(res.status, 401);
  });

  it('dodaje ogłoszenie (201), autor jest pierwszym graczem', async () => {
    const res = await api('POST', '/api/events', eventData(), jan.token);
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.players, 1);
    assert.strictEqual(res.body.free_slots, 2);
    assert.strictEqual(res.body.status, 'Planowane');
    eventId = res.body.id;
  });

  it('odrzuca datę z przeszłości (400)', async () => {
    const res = await api('POST', '/api/events', eventData({ date_time: hoursFromNow(-1) }), jan.token);
    assert.strictEqual(res.status, 400);
  });

  it('odrzuca nieznaną dyscyplinę i zły limit graczy (400)', async () => {
    const res = await api('POST', '/api/events', eventData({ sport_type: 'Szachy', max_players: 100 }), jan.token);
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.errors.length, 2);
  });

  it('odrzuca miejsce poza Białymstokiem (400)', async () => {
    const res = await api('POST', '/api/events', eventData({ latitude: 52.23, longitude: 21.01 }), jan.token);
    assert.strictEqual(res.status, 400);
  });

  it('zwraca szczegóły z listą uczestników (200)', async () => {
    const res = await api('GET', `/api/events/${eventId}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.participants.length, 1);
    assert.strictEqual(res.body.participants[0].username, 'jan');
  });

  it('nieistniejące wydarzenie zwraca 404', async () => {
    assert.strictEqual((await api('GET', '/api/events/99999')).status, 404);
    assert.strictEqual((await api('GET', '/api/events/abc')).status, 404);
  });

  it('cudzego ogłoszenia nie można edytować ani usunąć (403)', async () => {
    assert.strictEqual((await api('PUT', `/api/events/${eventId}`, eventData(), ola.token)).status, 403);
    assert.strictEqual((await api('DELETE', `/api/events/${eventId}`, undefined, ola.token)).status, 403);
  });

  it('autor może edytować ogłoszenie (200)', async () => {
    const res = await api('PUT', `/api/events/${eventId}`, eventData({ title: 'Nowy tytuł' }), jan.token);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.title, 'Nowy tytuł');
  });

  it('autor może usunąć ogłoszenie (200), potem jest 404', async () => {
    const created = await api('POST', '/api/events', eventData({ title: 'Do usunięcia' }), jan.token);
    const res = await api('DELETE', `/api/events/${created.body.id}`, undefined, jan.token);
    assert.strictEqual(res.status, 200);
    assert.strictEqual((await api('GET', `/api/events/${created.body.id}`)).status, 404);
  });
});

describe('Zapisy na mecz', () => {
  let autor, gracz1, gracz2, gracz3, eventId;

  before(async () => {
    autor = await createUser('autor');
    gracz1 = await createUser('gracz1');
    gracz2 = await createUser('gracz2');
    gracz3 = await createUser('gracz3');
    const res = await api('POST', '/api/events', eventData({ max_players: 2 }), autor.token);
    eventId = res.body.id;
  });

  it('gracz dołącza do meczu (201), wolnych miejsc ubywa', async () => {
    const res = await api('POST', `/api/events/${eventId}/join`, undefined, gracz1.token);
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.event.free_slots, 0);
    assert.strictEqual(res.body.event.status, 'Brak miejsc');
  });

  it('nie można zapisać się dwa razy (409)', async () => {
    const res = await api('POST', `/api/events/${eventId}/join`, undefined, gracz1.token);
    assert.strictEqual(res.status, 409);
  });

  it('nie można dołączyć, gdy brak miejsc (409)', async () => {
    const res = await api('POST', `/api/events/${eventId}/join`, undefined, gracz2.token);
    assert.strictEqual(res.status, 409);
    assert.strictEqual(res.body.message, 'Brak wolnych miejsc.');
  });

  it('limitu nie można zmniejszyć poniżej liczby zapisanych (409)', async () => {
    await api('PUT', `/api/events/${eventId}`, eventData({ max_players: 3 }), autor.token);
    await api('POST', `/api/events/${eventId}/join`, undefined, gracz2.token);
    const res = await api('PUT', `/api/events/${eventId}`, eventData({ max_players: 2 }), autor.token);
    assert.strictEqual(res.status, 409);
  });

  it('dwie osoby naraz na ostatnie miejsce - wchodzi tylko jedna', async () => {
    await api('PUT', `/api/events/${eventId}`, eventData({ max_players: 4 }), autor.token);
    const extra = await createUser('gracz4');
    const [a, b] = await Promise.all([
      api('POST', `/api/events/${eventId}/join`, undefined, gracz3.token),
      api('POST', `/api/events/${eventId}/join`, undefined, extra.token)
    ]);
    assert.deepStrictEqual([a.status, b.status].sort(), [201, 409]);
    const event = await api('GET', `/api/events/${eventId}`);
    assert.strictEqual(event.body.players, 4);
  });

  it('gracz może zrezygnować (200), miejsce wraca', async () => {
    const res = await api('DELETE', `/api/events/${eventId}/leave`, undefined, gracz1.token);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.event.free_slots, 1);
  });

  it('organizator nie może zrezygnować (400)', async () => {
    const res = await api('DELETE', `/api/events/${eventId}/leave`, undefined, autor.token);
    assert.strictEqual(res.status, 400);
  });

  it('profil (/me) pokazuje mecze zorganizowane i te, do których dołączył', async () => {
    const res = await api('GET', '/api/auth/me', undefined, gracz2.token);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.joined_events.length, 1);
    assert.strictEqual(res.body.organized_events.length, 0);
  });

  it('po zakończeniu meczu nie można dołączyć ani edytować (400)', async () => {
    // przesuwamy datę meczu w przeszłość bezpośrednio w bazie
    const db = new sqlite3.Database(DB_PATH);
    await new Promise((resolve, reject) =>
      db.run('UPDATE events SET date_time = ? WHERE id = ?', [hoursFromNow(-1), eventId], (err) => (err ? reject(err) : resolve())));
    await new Promise((resolve) => db.close(resolve));

    const details = await api('GET', `/api/events/${eventId}`);
    assert.strictEqual(details.body.status, 'Zakończone');
    assert.strictEqual((await api('POST', `/api/events/${eventId}/join`, undefined, gracz1.token)).status, 400);
    assert.strictEqual((await api('PUT', `/api/events/${eventId}`, eventData(), autor.token)).status, 400);
  });
});

describe('Wyszukiwanie, filtrowanie i sortowanie', () => {
  before(async () => {
    const user = await createUser('filtry');
    await api('POST', '/api/events', eventData({ title: 'Tenis rano', sport_type: 'Tenis', date_time: hoursFromNow(5), skill_level: 'Zaawansowany', location_name: 'Korty, ul. Wiosenna' }), user.token);
    await api('POST', '/api/events', eventData({ title: 'Siatka w hali', sport_type: 'Siatkówka', date_time: hoursFromNow(100), max_players: 12, location_name: 'Hala, ul. Świerkowa' }), user.token);
  });

  it('filtruje po dyscyplinie', async () => {
    const res = await api('GET', '/api/events?sport=Tenis');
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.length > 0);
    assert.ok(res.body.every((e) => e.sport_type === 'Tenis'));
  });

  it('filtruje po poziomie', async () => {
    const res = await api('GET', '/api/events?level=Zaawansowany');
    assert.ok(res.body.every((e) => e.skill_level === 'Zaawansowany'));
  });

  it('wyszukuje po frazie w tytule lub miejscu', async () => {
    const res = await api('GET', '/api/events?q=hala');
    assert.ok(res.body.some((e) => e.title === 'Siatka w hali'));
    assert.ok(res.body.every((e) => (e.title + e.location_name).toLowerCase().includes('hal')));
  });

  it('pokazuje tylko mecze z wolnymi miejscami', async () => {
    const res = await api('GET', '/api/events?only_free=true');
    assert.ok(res.body.every((e) => e.free_slots > 0));
  });

  it('domyślnie ukrywa zakończone, a show_finished=true je pokazuje', async () => {
    const normal = await api('GET', '/api/events');
    const all = await api('GET', '/api/events?show_finished=true');
    assert.ok(normal.body.every((e) => e.status !== 'Zakończone'));
    assert.ok(all.body.some((e) => e.status === 'Zakończone'));
  });

  it('sortuje od najbliższego i od najdalszego terminu', async () => {
    const asc = (await api('GET', '/api/events?sort=date')).body.map((e) => e.date_time);
    const desc = (await api('GET', '/api/events?sort=-date')).body.map((e) => e.date_time);
    assert.deepStrictEqual(asc, [...asc].sort());
    assert.deepStrictEqual(desc, [...asc].reverse());
  });

  it('odrzuca nieznane wartości parametrów (400)', async () => {
    const res = await api('GET', '/api/events?sport=Szachy&sort=xyz');
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.errors.length, 2);
  });
});

describe('Obsługa błędów i bezpieczeństwo', () => {
  it('nieznany adres zwraca 404', async () => {
    assert.strictEqual((await api('GET', '/api/nie-ma-takiego')).status, 404);
  });

  it('niepoprawny JSON zwraca 400', async () => {
    const response = await fetch(BASE + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ to nie jest json'
    });
    assert.strictEqual(response.status, 400);
  });

  it('próba SQL injection w logowaniu nie działa (401)', async () => {
    const res = await api('POST', '/api/auth/login', { email: "' OR 1=1 --", password: 'cokolwiek' });
    assert.strictEqual(res.status, 401);
  });

  it('dokumentacja Swagger jest dostępna', async () => {
    const res = await api('GET', '/api-docs.json');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.info.title, 'ZagrajmyBIA API');
  });
});
