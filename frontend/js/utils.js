// Funkcje pomocnicze używane w całej aplikacji

export const SPORTS = [
  { name: 'Piłka nożna', emoji: '⚽' },
  { name: 'Koszykówka', emoji: '🏀' },
  { name: 'Siatkówka', emoji: '🏐' },
  { name: 'Tenis', emoji: '🎾' },
  { name: 'Piłka ręczna', emoji: '🤾' }
];

export const LEVELS = ['Dowolny', 'Początkujący', 'Średniozaawansowany', 'Zaawansowany'];

// Białystok i okolice - te same granice co na backendzie
export const AREA = { minLat: 52.95, maxLat: 53.30, minLng: 22.90, maxLng: 23.45 };
export const BIALYSTOK = [53.1325, 23.1688];

export function sportEmoji(name) {
  const sport = SPORTS.find((s) => s.name === name);
  return sport ? sport.emoji : '🏅';
}

// Tworzenie elementów DOM. Tekst zawsze trafia do textContent,
// dzięki czemu dane od użytkowników nie są interpretowane jako HTML (ochrona przed XSS).
export function el(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') element.className = value;
    else if (key.startsWith('on')) element.addEventListener(key.slice(2), value);
    else element.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    element.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return element;
}

// Ikony SVG (stałe, nie pochodzą od użytkownika)
const ICONS = {
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 22s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.6" y1="13.5" x2="15.4" y2="17.5"/><line x1="15.4" y1="6.5" x2="8.6" y2="10.5"/></svg>',
  people: '<svg viewBox="0 0 36 24"><circle cx="11" cy="7" r="4.5"/><circle cx="25" cy="7" r="4.5"/><circle cx="18" cy="9" r="5"/><path d="M2 22c0-5 4-8 9-8 2 0 3 .4 4 1-2 1.6-3 4-3 7z"/><path d="M34 22c0-5-4-8-9-8-2 0-3 .4-4 1 2 1.6 3 4 3 7z"/><path d="M8 23c0-5 4-9 10-9s10 4 10 9z"/></svg>'
};

export function icon(name) {
  const span = document.createElement('span');
  span.style.display = 'inline-flex';
  span.innerHTML = ICONS[name];
  return span;
}

// "Dzisiaj, 15:45", "Jutro, 18:00" albo "pt 14.11.2026, 18:00"
export function formatDate(iso) {
  const date = new Date(iso);
  if (isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);

  if (date.toDateString() === today.toDateString()) return 'Dzisiaj, ' + time;
  if (date.toDateString() === tomorrow.toDateString()) return 'Jutro, ' + time;
  const day = date.toLocaleDateString('pl-PL', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
  return day + ', ' + time;
}

// Data ISO -> wartość do <input type="datetime-local"> (czas lokalny)
export function toLocalInput(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Klucz dnia w czasie lokalnym, np. "2026-11-09"
export function dayKey(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function statusClass(status) {
  if (status === 'Planowane') return 'status-ok';
  if (status === 'Brak miejsc') return 'status-full';
  return 'status-done';
}

let toastTimer = null;
export function toast(message, isError = false) {
  const box = document.getElementById('toast');
  box.textContent = message;
  box.classList.toggle('error', isError);
  box.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.add('hidden'), 3500);
}

export function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}
