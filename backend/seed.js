// Dane przykładowe do prezentacji: npm run seed
// Dodaje 3 użytkowników i kilka wydarzeń (tylko gdy baza jest pusta).
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { db, dbGet, dbRun, ready } = require('./db');

// Data za X dni o podanej godzinie (żeby wydarzenia zawsze były w przyszłości)
function inDays(days, hour) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

async function seed() {
  await ready;

  const count = await dbGet('SELECT COUNT(*) AS count FROM users');
  if (count.count > 0) {
    console.log('Baza zawiera już dane - pomijam. Usuń plik database.sqlite, aby zacząć od nowa.');
    return;
  }

  const hash = await bcrypt.hash('haslo1234', 10);
  const users = [
    ['jan_kowalski', 'jan@test.pl'],
    ['anna_nowak', 'anna@test.pl'],
    ['piotr_wisniewski', 'piotr@test.pl']
  ];
  const ids = [];
  for (const [username, email] of users) {
    const result = await dbRun('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)', [username, email, hash]);
    ids.push(result.lastID);
  }
  const [jan, anna, piotr] = ids;

  // [tytuł, dyscyplina, data, miejsce, lat, lng, limit, poziom, opis, autor, dodatkowi uczestnicy]
  const events = [
    ['Wieczorna piłka na Orliku', 'Piłka nożna', inDays(1, 18), 'Orlik, ul. Wiejska 45A', 53.1170, 23.1466, 10, 'Dowolny', 'Gramy 5 na 5, piłka będzie.', jan, [anna]],
    ['Kosz 1 na 1', 'Koszykówka', inDays(2, 17), 'Boisko przy ul. Słonecznej', 53.1235, 23.1610, 2, 'Średniozaawansowany', 'Gramy 1 na 1 do 21 punktów.', anna, [piotr]],
    ['Siatkówka w hali', 'Siatkówka', inDays(4, 19), 'Hala sportowa, ul. Świerkowa 20', 53.1290, 23.1520, 12, 'Początkujący', '', piotr, []],
    ['Sparing tenisowy', 'Tenis', inDays(6, 10), 'Korty tenisowe, ul. Wiosenna', 53.1105, 23.1530, 4, 'Zaawansowany', 'Mam rakiety na zapas.', jan, []]
  ];

  for (const e of events) {
    const result = await dbRun(`
      INSERT INTO events (title, sport_type, date_time, location_name, latitude, longitude,
                          max_players, skill_level, description, author_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, e.slice(0, 10));
    // autor + dodatkowi uczestnicy
    for (const userId of [e[9], ...e[10]]) {
      await dbRun('INSERT INTO event_participants (event_id, user_id) VALUES (?, ?)', [result.lastID, userId]);
    }
  }

  console.log('Dodano dane przykładowe. Konta (hasło: haslo1234): jan@test.pl, anna@test.pl, piotr@test.pl');
}

seed()
  .catch((err) => console.error('Błąd podczas dodawania danych:', err.message))
  .finally(() => db.close());
