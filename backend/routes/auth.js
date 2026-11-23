const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { dbGet, dbAll, dbRun } = require('../db');
const authMiddleware = require('../middleware/auth');
const { EVENT_SELECT, formatEvent } = require('../utils/eventUtils');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Walidacja danych rejestracji
function validateRegister(body) {
  const { username, email, password } = body;
  const errors = [];

  if (typeof username !== 'string' || username.trim().length < 3 || username.trim().length > 30) {
    errors.push('Nazwa użytkownika jest wymagana i musi mieć od 3 do 30 znaków.');
  }
  if (typeof email !== 'string' || email.trim().length > 100 || !EMAIL_REGEX.test(email.trim())) {
    errors.push('Podaj poprawny adres e-mail.');
  }
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
    errors.push('Hasło musi mieć od 8 do 72 znaków.');
  } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    errors.push('Hasło musi zawierać co najmniej jedną literę i jedną cyfrę.');
  }

  return errors;
}

// POST /api/auth/register - rejestracja nowego konta
router.post('/register', async (req, res, next) => {
  try {
    const errors = validateRegister(req.body);
    if (errors.length > 0) {
      return res.status(400).json({ message: 'Błąd walidacji', errors });
    }

    const username = req.body.username.trim();
    const email = req.body.email.trim().toLowerCase();

    const existing = await dbGet('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) {
      return res.status(409).json({ message: 'Użytkownik o podanym adresie e-mail już istnieje.' });
    }

    const passwordHash = await bcrypt.hash(req.body.password, 10);
    const result = await dbRun(
      'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
      [username, email, passwordHash]
    );

    res.status(201).json({
      message: 'Konto zostało pomyślnie utworzone.',
      user: { id: result.lastID, username, email }
    });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE')) {
      return res.status(409).json({ message: 'Użytkownik o podanym adresie e-mail już istnieje.' });
    }
    next(err);
  }
});

// POST /api/auth/login - logowanie i wygenerowanie tokena JWT
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ message: 'Błąd walidacji', errors: ['Podaj e-mail i hasło.'] });
    }

    const user = await dbGet('SELECT * FROM users WHERE email = ?', [email.trim().toLowerCase()]);

    // Ten sam komunikat dla złego e-maila i złego hasła
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ message: 'Nieprawidłowy e-mail lub hasło.' });
    }

    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '24h' });

    res.json({
      token,
      user: { id: user.id, username: user.username, email: user.email }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me - dane zalogowanego użytkownika
// razem z listą zorganizowanych meczów i meczów, do których dołączył (do panelu profilu)
router.get('/me', authMiddleware, async (req, res, next) => {
  try {
    const user = await dbGet('SELECT id, username, email, created_at FROM users WHERE id = ?', [req.user.id]);

    const organized = await dbAll(
      EVENT_SELECT + ' WHERE e.author_id = ? ORDER BY e.date_time ASC',
      [req.user.id]
    );
    const joined = await dbAll(
      EVENT_SELECT + `
        WHERE e.author_id != ?
          AND e.id IN (SELECT event_id FROM event_participants WHERE user_id = ?)
        ORDER BY e.date_time ASC`,
      [req.user.id, req.user.id]
    );

    res.json({
      ...user,
      organized_events: organized.map(formatEvent),
      joined_events: joined.map(formatEvent)
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
