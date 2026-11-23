const express = require('express');
const router = express.Router();
const { dbGet, dbAll, dbRun } = require('../db');
const authMiddleware = require('../middleware/auth');
const {
  SPORTS, LEVELS, EVENT_SELECT, getStatus, formatEvent, parseId, validateEventData, eventValues
} = require('../utils/eventUtils');

// Pobranie wydarzenia po id (albo undefined, gdy nie istnieje)
function findEvent(id) {
  return dbGet(EVENT_SELECT + ' WHERE e.id = ?', [id]);
}

function findParticipants(eventId) {
  return dbAll(`
    SELECT u.id, u.username, p.joined_at
    FROM event_participants p
    JOIN users u ON u.id = p.user_id
    WHERE p.event_id = ?
    ORDER BY p.id ASC
  `, [eventId]);
}

// Dozwolone sposoby sortowania (nazwa z adresu -> fragment SQL).
// Dzięki tej liście do zapytania nie trafi nic, czego nie przewidzieliśmy.
const SORT_OPTIONS = {
  'date': 'e.date_time ASC',           // najbliższe mecze
  '-date': 'e.date_time DESC',         // najdalsze
  '-created': 'e.id DESC',             // najnowsze ogłoszenia
  'free': '(e.max_players - players) DESC, e.date_time ASC', // najwięcej wolnych miejsc
  'title': 'e.title COLLATE NOCASE ASC'
};

// 1. GET /api/events - lista ogłoszeń z wyszukiwaniem, filtrowaniem i sortowaniem
// Parametry (wszystkie opcjonalne):
//   q             - szukana fraza w tytule lub lokalizacji
//   sport         - dyscyplina
//   level         - poziom zaawansowania
//   date_from     - od daty (ISO)
//   date_to       - do daty (ISO, bez tej chwili)
//   only_free     - true = tylko z wolnymi miejscami
//   show_finished - true = pokaż też zakończone (domyślnie ukryte)
//   sort          - date (domyślnie), -date, -created, title, free
router.get('/', async (req, res, next) => {
  try {
    const { q, sport, level, date_from, date_to, only_free, show_finished, sort } = req.query;
    const errors = [];
    const where = [];
    const params = [];

    if (q !== undefined) {
      if (typeof q !== 'string' || q.length > 100) {
        errors.push('Parametr q musi być tekstem o długości maksymalnie 100 znaków.');
      } else if (q.trim()) {
        // znaki % i _ mają w LIKE specjalne znaczenie, więc je poprzedzamy znakiem \
        const like = '%' + q.trim().replace(/[\\%_]/g, (c) => '\\' + c) + '%';
        where.push("(e.title LIKE ? ESCAPE '\\' OR e.location_name LIKE ? ESCAPE '\\')");
        params.push(like, like);
      }
    }

    if (sport !== undefined) {
      if (!SPORTS.includes(sport)) {
        errors.push('Parametr sport musi być jednym z: ' + SPORTS.join(', ') + '.');
      } else {
        where.push('e.sport_type = ?');
        params.push(sport);
      }
    }

    if (level !== undefined) {
      if (!LEVELS.includes(level)) {
        errors.push('Parametr level musi być jednym z: ' + LEVELS.join(', ') + '.');
      } else {
        where.push('e.skill_level = ?');
        params.push(level);
      }
    }

    for (const [name, value, operator] of [['date_from', date_from, '>='], ['date_to', date_to, '<']]) {
      if (value === undefined) continue;
      const date = typeof value === 'string' ? new Date(value) : null;
      if (!date || isNaN(date.getTime())) {
        errors.push(`Parametr ${name} musi być poprawną datą, np. 2026-12-01T00:00:00.000Z.`);
      } else {
        where.push(`e.date_time ${operator} ?`);
        params.push(date.toISOString());
      }
    }

    for (const [name, value] of [['only_free', only_free], ['show_finished', show_finished]]) {
      if (value !== undefined && value !== 'true' && value !== 'false') {
        errors.push(`Parametr ${name} może mieć wartość true albo false.`);
      }
    }
    if (show_finished !== 'true') {
      where.push('e.date_time > ?');
      params.push(new Date().toISOString());
    }
    if (only_free === 'true') {
      where.push('(SELECT COUNT(*) FROM event_participants p WHERE p.event_id = e.id) < e.max_players');
    }

    if (sort !== undefined && !SORT_OPTIONS[sort]) {
      errors.push('Parametr sort może mieć wartość: ' + Object.keys(SORT_OPTIONS).join(', ') + '.');
    }

    if (errors.length > 0) {
      return res.status(400).json({ message: 'Błąd walidacji', errors });
    }

    const orderBy = SORT_OPTIONS[sort || 'date'];

    let sql = EVENT_SELECT;
    if (where.length > 0) sql += ' WHERE ' + where.join(' AND ');
    sql += ` ORDER BY ${orderBy}, e.id ASC`;

    const rows = await dbAll(sql, params);
    res.json(rows.map(formatEvent));
  } catch (err) {
    next(err);
  }
});

// 2. GET /api/events/:id - szczegóły ogłoszenia wraz z listą uczestników
router.get('/:id', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const event = id && await findEvent(id);
    if (!event) {
      return res.status(404).json({ message: 'Nie znaleziono wydarzenia o podanym ID.' });
    }

    const participants = await findParticipants(id);
    res.json({ ...formatEvent(event), participants });
  } catch (err) {
    next(err);
  }
});

// 3. POST /api/events - dodanie ogłoszenia (wymaga zalogowania)
// Autor jest od razu zapisywany jako pierwszy uczestnik.
router.post('/', authMiddleware, async (req, res, next) => {
  try {
    const errors = validateEventData(req.body);
    if (errors.length > 0) {
      return res.status(400).json({ message: 'Błąd walidacji', errors });
    }

    const result = await dbRun(`
      INSERT INTO events (title, sport_type, date_time, location_name, latitude, longitude,
                          max_players, skill_level, description, author_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [...eventValues(req.body), req.user.id]);

    await dbRun('INSERT INTO event_participants (event_id, user_id) VALUES (?, ?)', [result.lastID, req.user.id]);

    const event = await findEvent(result.lastID);
    res.status(201).json(formatEvent(event));
  } catch (err) {
    next(err);
  }
});

// 4. PUT /api/events/:id - edycja ogłoszenia (tylko autor)
router.put('/:id', authMiddleware, async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const event = id && await findEvent(id);
    if (!event) {
      return res.status(404).json({ message: 'Nie znaleziono wydarzenia o podanym ID.' });
    }
    if (event.author_id !== req.user.id) {
      return res.status(403).json({ message: 'Tylko autor może edytować ogłoszenie.' });
    }
    if (getStatus(event) === 'Zakończone') {
      return res.status(400).json({ message: 'Nie można edytować zakończonego wydarzenia.' });
    }

    const errors = validateEventData(req.body);
    if (errors.length > 0) {
      return res.status(400).json({ message: 'Błąd walidacji', errors });
    }

    // Limit graczy nie może być mniejszy niż liczba zapisanych osób.
    // Warunek jest w samym UPDATE, żeby nikt nie dołączył w międzyczasie.
    const result = await dbRun(`
      UPDATE events
      SET title = ?, sport_type = ?, date_time = ?, location_name = ?, latitude = ?, longitude = ?,
          max_players = ?, skill_level = ?, description = ?
      WHERE id = ? AND ? >= (SELECT COUNT(*) FROM event_participants WHERE event_id = ?)
    `, [...eventValues(req.body), id, req.body.max_players, id]);

    if (result.changes === 0) {
      return res.status(409).json({ message: 'Limit graczy nie może być mniejszy niż liczba osób już zapisanych.' });
    }

    const updated = await findEvent(id);
    res.json(formatEvent(updated));
  } catch (err) {
    next(err);
  }
});

// 5. DELETE /api/events/:id - usunięcie ogłoszenia (tylko autor)
router.delete('/:id', authMiddleware, async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const event = id && await findEvent(id);
    if (!event) {
      return res.status(404).json({ message: 'Nie znaleziono wydarzenia o podanym ID.' });
    }
    if (event.author_id !== req.user.id) {
      return res.status(403).json({ message: 'Tylko autor może usunąć ogłoszenie.' });
    }

    // zapisy uczestników usuwają się same (ON DELETE CASCADE)
    await dbRun('DELETE FROM events WHERE id = ?', [id]);
    res.json({ message: 'Wydarzenie zostało usunięte.' });
  } catch (err) {
    next(err);
  }
});

// 6. GET /api/events/:id/participants - lista uczestników
router.get('/:id/participants', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const event = id && await findEvent(id);
    if (!event) {
      return res.status(404).json({ message: 'Nie znaleziono wydarzenia o podanym ID.' });
    }
    res.json(await findParticipants(id));
  } catch (err) {
    next(err);
  }
});

// 7. POST /api/events/:id/join - rezerwacja miejsca w meczu
router.post('/:id/join', authMiddleware, async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const event = id && await findEvent(id);
    if (!event) {
      return res.status(404).json({ message: 'Nie znaleziono wydarzenia o podanym ID.' });
    }
    if (getStatus(event) === 'Zakończone') {
      return res.status(400).json({ message: 'To wydarzenie już się odbyło.' });
    }

    const alreadyJoined = await dbGet(
      'SELECT id FROM event_participants WHERE event_id = ? AND user_id = ?',
      [id, req.user.id]
    );
    if (alreadyJoined) {
      return res.status(409).json({ message: 'Już jesteś zapisany na to wydarzenie.' });
    }

    // Zapis tylko wtedy, gdy są wolne miejsca. Sprawdzenie jest w tym samym zapytaniu,
    // żeby dwie osoby naraz nie zajęły ostatniego miejsca.
    const result = await dbRun(`
      INSERT INTO event_participants (event_id, user_id)
      SELECT ?, ?
      WHERE (SELECT COUNT(*) FROM event_participants WHERE event_id = ?)
          < (SELECT max_players FROM events WHERE id = ?)
    `, [id, req.user.id, id, id]);

    if (result.changes === 0) {
      return res.status(409).json({ message: 'Brak wolnych miejsc.' });
    }

    const updated = await findEvent(id);
    res.status(201).json({ message: 'Dołączono do wydarzenia.', event: formatEvent(updated) });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ message: 'Już jesteś zapisany na to wydarzenie.' });
    }
    next(err);
  }
});

// 8. DELETE /api/events/:id/leave - rezygnacja z udziału
router.delete('/:id/leave', authMiddleware, async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    const event = id && await findEvent(id);
    if (!event) {
      return res.status(404).json({ message: 'Nie znaleziono wydarzenia o podanym ID.' });
    }
    if (event.author_id === req.user.id) {
      return res.status(400).json({ message: 'Organizator nie może zrezygnować. Może usunąć ogłoszenie.' });
    }
    if (getStatus(event) === 'Zakończone') {
      return res.status(400).json({ message: 'To wydarzenie już się odbyło.' });
    }

    const result = await dbRun(
      'DELETE FROM event_participants WHERE event_id = ? AND user_id = ?',
      [id, req.user.id]
    );
    if (result.changes === 0) {
      return res.status(404).json({ message: 'Nie jesteś zapisany na to wydarzenie.' });
    }

    const updated = await findEvent(id);
    res.json({ message: 'Zrezygnowano z udziału.', event: formatEvent(updated) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
