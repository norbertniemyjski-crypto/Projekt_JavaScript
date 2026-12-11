import sqlite3 from 'sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// W ES Modules nie ma __dirname, więc wyliczamy go z adresu tego pliku
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Ścieżka do pliku bazy danych
const dbPath = process.env.DB_PATH || path.resolve(__dirname, 'database.sqlite');

// Połączenie z bazą danych (jeśli plik nie istnieje, SQLite go utworzy)
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Błąd połączenia z bazą danych SQLite:', err.message);
    process.exit(1);
  }
  console.log('Połączono z bazą danych SQLite.');
});

// Obietnica spełniona, gdy tabele są gotowe (używa jej skrypt seed.js)
let markReady;
const ready = new Promise((resolve) => { markReady = resolve; });

// Tworzenie tabel
db.serialize(() => {
  // Klucze obce są w SQLite domyślnie wyłączone
  db.run('PRAGMA foreign_keys = ON');

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      sport_type TEXT NOT NULL,
      date_time TEXT NOT NULL,
      location_name TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      max_players INTEGER NOT NULL,
      skill_level TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      author_id INTEGER NOT NULL,
      FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS event_participants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (event_id, user_id),
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `, (err) => {
    if (err) {
      console.error('Błąd podczas tworzenia tabel:', err.message);
      process.exit(1);
    }
    console.log('Tabele users, events i event_participants są gotowe.');
    markReady();
  });
});

// Wersje funkcji bazy zwracające Promise, żeby w trasach używać async/await
function dbGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
  });
}

function dbAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });
}

function dbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

export { db, dbGet, dbAll, dbRun, ready };
