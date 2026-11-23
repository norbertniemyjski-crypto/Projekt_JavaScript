const express = require('express');
const cors = require('cors');
const path = require('path');
const swaggerUi = require('swagger-ui-express');
require('dotenv').config();

// Bez sekretu nie da się bezpiecznie podpisywać tokenów
if (!process.env.JWT_SECRET) {
  console.error('Brak JWT_SECRET w pliku .env - skopiuj .env.example jako .env i uzupełnij.');
  process.exit(1);
}

require('./db'); // połączenie z bazą i utworzenie tabel
const swaggerDocument = require('./swagger');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '20kb' }));

// Frontend (pliki z folderu ../frontend): http://localhost:3000
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// Dokumentacja API (Swagger UI): http://localhost:3000/api-docs
app.get('/api-docs.json', (req, res) => res.json(swaggerDocument));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Trasy (Routes)
const authRouter = require('./routes/auth');
const eventsRouter = require('./routes/events');

app.use('/api/auth', authRouter);
app.use('/api/events', eventsRouter);

// Obsługa 404
app.use((req, res) => {
  res.status(404).json({ message: 'Podany zasób nie istnieje (404).' });
});

// Obsługa błędów
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Nieprawidłowy format JSON w treści żądania.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Za duże dane w żądaniu.' });
  }
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ message: 'Nieprawidłowe żądanie.' });
  }
  console.error('Błąd serwera:', err);
  res.status(500).json({ message: 'Wewnętrzny błąd serwera.' });
});

app.listen(PORT, () => {
  console.log(`Aplikacja: http://localhost:${PORT}`);
  console.log(`Dokumentacja API: http://localhost:${PORT}/api-docs`);
});
