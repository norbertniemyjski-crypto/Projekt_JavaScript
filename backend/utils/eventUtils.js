// Wspólne stałe i funkcje dla wydarzeń (logika biznesowa i walidacja)

const SPORTS = ['Piłka nożna', 'Koszykówka', 'Siatkówka', 'Tenis', 'Piłka ręczna'];
const LEVELS = ['Dowolny', 'Początkujący', 'Średniozaawansowany', 'Zaawansowany'];

// Białystok i okolice (prostokąt na mapie)
const AREA = { minLat: 52.95, maxLat: 53.30, minLng: 22.90, maxLng: 23.45 };

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 50;

// Zapytanie o wydarzenie razem z nazwą autora i liczbą zapisanych graczy
const EVENT_SELECT = `
  SELECT e.*,
    u.username AS author_name,
    (SELECT COUNT(*) FROM event_participants p WHERE p.event_id = e.id) AS players
  FROM events e
  JOIN users u ON u.id = e.author_id
`;

// Status liczony automatycznie przy każdym odczycie
function getStatus(event) {
  if (new Date(event.date_time) <= new Date()) return 'Zakończone';
  if (event.players >= event.max_players) return 'Brak miejsc';
  return 'Planowane';
}

// Dodaje do wydarzenia pola wyliczane: wolne miejsca i status
function formatEvent(row) {
  return {
    ...row,
    free_slots: Math.max(row.max_players - row.players, 0),
    status: getStatus(row)
  };
}

// Id z adresu musi być dodatnią liczbą całkowitą
function parseId(value) {
  if (!/^\d{1,9}$/.test(value)) return null;
  const id = Number(value);
  return id > 0 ? id : null;
}

function isText(value) {
  return typeof value === 'string';
}

// Walidacja danych wydarzenia (POST i PUT)
function validateEventData(body) {
  const errors = [];
  const { title, sport_type, date_time, location_name, latitude, longitude, max_players, skill_level, description } = body;

  if (!isText(title) || title.trim().length < 3 || title.trim().length > 100) {
    errors.push('Tytuł jest wymagany i musi mieć od 3 do 100 znaków.');
  }

  if (!SPORTS.includes(sport_type)) {
    errors.push('Dyscyplina musi być jedną z: ' + SPORTS.join(', ') + '.');
  }

  const date = isText(date_time) ? new Date(date_time) : null;
  if (!date || isNaN(date.getTime())) {
    errors.push('Data i godzina są wymagane w formacie ISO, np. 2026-12-01T18:00:00.000Z.');
  } else if (date <= new Date()) {
    errors.push('Data wydarzenia musi być w przyszłości.');
  }

  if (!isText(location_name) || location_name.trim().length < 3 || location_name.trim().length > 150) {
    errors.push('Lokalizacja jest wymagana i musi mieć od 3 do 150 znaków.');
  }

  if (typeof latitude !== 'number' || latitude < AREA.minLat || latitude > AREA.maxLat) {
    errors.push(`Szerokość geograficzna (latitude) musi być liczbą od ${AREA.minLat} do ${AREA.maxLat} (Białystok i okolice).`);
  }
  if (typeof longitude !== 'number' || longitude < AREA.minLng || longitude > AREA.maxLng) {
    errors.push(`Długość geograficzna (longitude) musi być liczbą od ${AREA.minLng} do ${AREA.maxLng} (Białystok i okolice).`);
  }

  if (!Number.isInteger(max_players) || max_players < MIN_PLAYERS || max_players > MAX_PLAYERS) {
    errors.push(`Limit graczy musi być liczbą całkowitą od ${MIN_PLAYERS} do ${MAX_PLAYERS}.`);
  }

  if (!LEVELS.includes(skill_level)) {
    errors.push('Poziom zaawansowania musi być jednym z: ' + LEVELS.join(', ') + '.');
  }

  if (description !== undefined && description !== null && (!isText(description) || description.length > 1000)) {
    errors.push('Opis musi być tekstem o długości maksymalnie 1000 znaków.');
  }

  return errors;
}

// Wartości do zapisania w bazie (po oczyszczeniu)
function eventValues(body) {
  return [
    body.title.trim(),
    body.sport_type,
    new Date(body.date_time).toISOString(),
    body.location_name.trim(),
    body.latitude,
    body.longitude,
    body.max_players,
    body.skill_level,
    isText(body.description) ? body.description.trim() : ''
  ];
}

module.exports = {
  SPORTS, LEVELS, AREA, MIN_PLAYERS, MAX_PLAYERS, EVENT_SELECT,
  getStatus, formatEvent, parseId, validateEventData, eventValues
};
