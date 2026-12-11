import 'dotenv/config'; // wczytanie zmiennych z pliku .env - musi być pierwsze
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import swaggerUi from 'swagger-ui-express';

import './db.js'; // połączenie z bazą i utworzenie tabel
import swaggerDocument from './swagger.js';
import authRouter from './routes/auth.js';
import eventsRouter from './routes/events.js';

// Bez sekretu nie da się bezpiecznie podpisywać tokenów
if (!process.env.JWT_SECRET) {
  console.error('Brak JWT_SECRET w pliku .env - skopiuj .env.example jako .env i uzupełnij.');
  process.exit(1);
}

// W ES Modules nie ma __dirname, więc wyliczamy go z adresu tego pliku
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '20kb' }));

// Zbudowany frontend Vue (npm run build w folderze frontend): http://localhost:3000
const frontendPath = path.join(__dirname, '..', 'frontend', 'dist');
app.use(express.static(frontendPath));

// Dokumentacja API (Swagger UI): http://localhost:3000/api-docs
app.get('/api-docs.json', (req, res) => res.json(swaggerDocument));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Trasy (Routes)
app.use('/api/auth', authRouter);
app.use('/api/events', eventsRouter);

// Odświeżenie podstrony aplikacji Vue (np. /events/5) - zwracamy index.html,
// a dalej trasą zajmuje się Vue Router
app.get(/^\/(?!api).*/, (req, res, next) => {
  res.sendFile(path.join(frontendPath, 'index.html'), (err) => {
    if (err) next();
  });
});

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
