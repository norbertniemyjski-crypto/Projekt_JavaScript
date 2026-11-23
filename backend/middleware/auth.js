const jwt = require('jsonwebtoken');
const { dbGet } = require('../db');

// Middleware sprawdzające token JWT z nagłówka "Authorization: Bearer <token>"
module.exports = async function (req, res, next) {
  const header = req.header('Authorization');

  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Brak tokena, dostęp odmówiony.' });
  }

  const token = header.slice(7).trim();

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    return res.status(401).json({ message: 'Nieprawidłowy lub wygasły token.' });
  }

  if (!decoded || !Number.isInteger(decoded.id)) {
    return res.status(401).json({ message: 'Nieprawidłowy token.' });
  }

  try {
    // Sprawdzamy, czy użytkownik z tokena nadal istnieje
    const user = await dbGet('SELECT id, username, email FROM users WHERE id = ?', [decoded.id]);
    if (!user) {
      return res.status(401).json({ message: 'Użytkownik z tokena nie istnieje.' });
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};
