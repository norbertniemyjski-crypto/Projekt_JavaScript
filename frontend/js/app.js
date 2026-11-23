import { api, getToken, getSavedUser, saveLogin, clearLogin, setUnauthorizedHandler } from './api.js';
import {
  SPORTS, LEVELS, AREA, BIALYSTOK, sportEmoji, el, icon, formatDate, toLocalInput,
  dayKey, statusClass, toast, debounce
} from './utils.js';

// ================== STAN APLIKACJI ==================
const state = {
  user: getToken() ? getSavedUser() : null,
  events: [],              // ogłoszenia z API (lista i mapa)
  eventsJson: '',
  myEventIds: new Set(),   // id meczów, na które użytkownik jest zapisany
  filters: { q: '', sport: '', level: '', date: '', only_free: false, show_finished: false, sort: 'date' },
  base: 'main',            // 'main' albo 'profile'
  myEvents: { organized: [], joined: [] },
  calendarMonth: new Date(),
  selectedDay: null,
  pendingAction: null,     // co zrobić po zalogowaniu
  detailsTimer: null,
  modalMaps: []
};

let map = null;
const markers = new Map();
let loadCounter = 0;

// ================== MAPA ==================
function initMap() {
  if (!window.L) {
    document.getElementById('map').append(
      el('p', { class: 'empty' }, 'Nie udało się załadować mapy (sprawdź połączenie z internetem).')
    );
    return;
  }
  map = L.map('map').setView(BIALYSTOK, 13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);
}

function createSmallMap(container, lat, lng, zoom = 15) {
  if (!window.L) {
    container.append(el('p', { class: 'hint' }, 'Mapa niedostępna.'));
    return null;
  }
  const small = L.map(container).setView([lat, lng], zoom);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(small);
  state.modalMaps.push(small);
  // mapa w oknie modalnym musi przeliczyć rozmiar po wyświetleniu
  setTimeout(() => small.invalidateSize(), 50);
  return small;
}

function renderMarkers() {
  if (!map) return;
  for (const marker of markers.values()) marker.remove();
  markers.clear();

  for (const event of state.events) {
    const popup = el('div', { class: 'popup' },
      el('b', {}, sportEmoji(event.sport_type) + ' ' + event.title),
      el('div', {}, formatDate(event.date_time)),
      el('div', {}, event.location_name),
      el('div', {}, `Wolne miejsca: ${event.free_slots} / ${event.max_players}`),
      el('button', { class: 'btn btn-navy btn-small', onclick: () => openDetails(event.id) }, 'Więcej')
    );
    const marker = L.marker([event.latitude, event.longitude]).addTo(map).bindPopup(popup);
    marker.on('click', () => highlightCard(event.id));
    markers.set(event.id, marker);
  }
}

function focusOnMap(event) {
  const marker = markers.get(event.id);
  if (!map || !marker) return;
  map.setView([event.latitude, event.longitude], Math.max(map.getZoom(), 15));
  marker.openPopup();
}

function highlightCard(id) {
  document.querySelectorAll('.card.highlight').forEach((c) => c.classList.remove('highlight'));
  const card = document.querySelector(`.card[data-id="${Number(id)}"]`);
  if (card) {
    card.classList.add('highlight');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

// ================== LISTA WYDARZEŃ ==================
// Parametry wyszukiwania, filtrowania i sortowania dla GET /api/events
function buildQuery() {
  const f = state.filters;
  const query = { q: f.q.trim(), sport: f.sport, level: f.level, sort: f.sort };
  if (f.only_free) query.only_free = 'true';
  if (f.show_finished) query.show_finished = 'true';
  if (f.date) {
    // wybrany dzień w czasie lokalnym -> zakres od północy do północy
    const [y, m, d] = f.date.split('-').map(Number);
    query.date_from = new Date(y, m - 1, d).toISOString();
    query.date_to = new Date(y, m - 1, d + 1).toISOString();
  }
  return query;
}

// zmiana filtra = nowe zapytanie do API
function applyFilters() {
  loadEvents(true);
}

// API nie zwraca informacji "czy to mój mecz", więc liczymy ją tutaj
function decorate(event) {
  const userId = state.user ? state.user.id : null;
  return {
    ...event,
    is_author: userId !== null && event.author_id === userId,
    is_joined: userId !== null && (event.participants
      ? event.participants.some((p) => p.id === userId)
      : state.myEventIds.has(event.id))
  };
}

async function loadEvents(force = false) {
  const myNumber = ++loadCounter;
  try {
    const events = (await api.getEvents(buildQuery())).map(decorate);
    if (myNumber !== loadCounter) return; // przyszła już nowsza odpowiedź
    const json = JSON.stringify(events);
    if (!force && json === state.eventsJson) return; // nic się nie zmieniło
    state.events = events;
    state.eventsJson = json;
    renderList();
    renderMarkers();
  } catch (err) {
    if (myNumber === loadCounter) toast(err.message, true);
  }
}

function renderList() {
  const list = document.getElementById('events-list');
  list.replaceChildren();
  if (state.events.length === 0) {
    list.append(el('p', { class: 'empty' }, 'Brak wydarzeń spełniających kryteria. Stwórz własne!'));
    return;
  }
  for (const event of state.events) list.append(renderCard(event));
}

function renderCard(event) {
  const card = el('article', { class: 'card' + (event.status === 'Zakończone' ? ' finished' : ''), 'data-id': event.id },
    el('div', { class: 'card-sport' },
      el('span', { class: 'emoji' }, sportEmoji(event.sport_type)),
      event.sport_type,
      el('span', { class: 'status ' + statusClass(event.status) }, event.status)
    ),
    el('div', { class: 'card-title' }, event.title),
    el('button', { class: 'share-btn', title: 'Udostępnij', 'aria-label': 'Udostępnij', onclick: () => shareEvent(event) }, icon('share')),
    el('div', { class: 'card-info' },
      el('div', {}, icon('clock'), formatDate(event.date_time)),
      el('div', {}, icon('pin'), event.location_name)
    ),
    el('div', { class: 'card-bottom' },
      el('div', { class: 'players', title: 'Zapisani / limit' }, icon('people'), `${event.players} / ${event.max_players}`),
      el('div', { class: 'card-buttons' },
        actionButton(event),
        el('button', { class: 'btn btn-navy', onclick: () => openDetails(event.id) }, 'Więcej')
      )
    )
  );
  card.addEventListener('click', (e) => {
    if (!e.target.closest('button')) {
      highlightCard(event.id);
      focusOnMap(event);
    }
  });
  return card;
}

// Przycisk zależy od stanu wydarzenia i tego, kim jest użytkownik
function actionButton(event, onDone) {
  if (event.status === 'Zakończone') {
    return el('button', { class: 'btn btn-light', disabled: true }, 'Zakończone');
  }
  if (event.is_author) {
    return el('button', { class: 'btn btn-orange', onclick: () => openEventForm(event) }, 'Edytuj');
  }
  if (event.is_joined) {
    return el('button', { class: 'btn btn-outline', onclick: (e) => leaveEvent(event.id, e.currentTarget, onDone) }, 'Rezygnuj');
  }
  if (event.free_slots <= 0) {
    return el('button', { class: 'btn btn-light', disabled: true }, 'Brak miejsc');
  }
  return el('button', { class: 'btn btn-orange', onclick: (e) => joinEvent(event.id, e.currentTarget, onDone) }, 'Dołącz');
}

async function joinEvent(id, button, onDone) {
  if (!state.user) {
    state.pendingAction = () => joinEvent(id, null, onDone);
    toast('Zaloguj się, aby dołączyć do meczu.');
    openLogin();
    return;
  }
  if (button) button.disabled = true;
  try {
    await api.join(id);
    toast('Dołączono do meczu!');
  } catch (err) {
    toast(err.message, true);
  }
  await refreshAll();
  if (onDone) onDone();
}

async function leaveEvent(id, button, onDone) {
  if (!confirm('Na pewno chcesz zrezygnować z udziału?')) return;
  if (button) button.disabled = true;
  try {
    await api.leave(id);
    toast('Zrezygnowano z udziału.');
  } catch (err) {
    toast(err.message, true);
  }
  await refreshAll();
  if (onDone) onDone();
}

async function shareEvent(event) {
  const url = location.origin + location.pathname + '#/event/' + event.id;
  const text = `${event.sport_type}: ${event.title} - ${formatDate(event.date_time)}, ${event.location_name}`;
  try {
    if (navigator.share) {
      await navigator.share({ title: 'ZagrajmyBIA', text, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    toast('Skopiowano link do schowka.');
  } catch (err) {
    if (err && err.name === 'AbortError') return; // użytkownik anulował
    prompt('Skopiuj link:', url);
  }
}

// odświeżenie wszystkiego, co może się zmienić po akcji użytkownika
async function refreshAll() {
  if (state.user) await loadMyEvents();
  await loadEvents(true);
  if (state.base === 'profile') renderProfile();
}

// ================== FILTRY ==================
function initFilters() {
  const sportBox = document.getElementById('sport-buttons');
  for (const sport of SPORTS) {
    const button = el('button', { class: 'sport-btn', 'data-sport': sport.name },
      el('span', { class: 'emoji' }, sport.emoji), sport.name);
    button.addEventListener('click', () => {
      state.filters.sport = state.filters.sport === sport.name ? '' : sport.name;
      sportBox.querySelectorAll('.sport-btn').forEach((b) =>
        b.classList.toggle('active', b.dataset.sport === state.filters.sport));
      applyFilters();
    });
    sportBox.append(button);
  }

  const levelSelect = document.getElementById('level-select');
  for (const level of LEVELS) levelSelect.append(el('option', { value: level }, level));
  levelSelect.addEventListener('change', () => { state.filters.level = levelSelect.value; applyFilters(); });

  const sortSelect = document.getElementById('sort-select');
  sortSelect.addEventListener('change', () => { state.filters.sort = sortSelect.value; applyFilters(); });

  const free = document.getElementById('free-check');
  free.addEventListener('change', () => { state.filters.only_free = free.checked; applyFilters(); });

  const finished = document.getElementById('finished-check');
  finished.addEventListener('change', () => { state.filters.show_finished = finished.checked; applyFilters(); });

  const search = document.getElementById('search-input');
  const searchLater = debounce(() => {
    state.filters.q = search.value.slice(0, 100);
    if (state.base !== 'main') location.hash = '#/';
    applyFilters();
  }, 300);
  search.addEventListener('input', searchLater);
  document.getElementById('search-clear').addEventListener('click', () => {
    search.value = '';
    state.filters.q = '';
    applyFilters();
  });

  // wybór daty
  const dateMenu = document.getElementById('date-menu');
  const dateInput = document.getElementById('date-input');
  const dateLabel = document.getElementById('date-label');
  const setDate = (value) => {
    state.filters.date = value;
    dateInput.value = value;
    dateLabel.textContent = value ? new Date(value + 'T12:00').toLocaleDateString('pl-PL') : 'Wybór daty';
    applyFilters();
  };
  document.getElementById('date-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    dateMenu.classList.toggle('hidden');
  });
  dateInput.addEventListener('change', () => {
    if (!dateInput.value || /^\d{4}-\d{2}-\d{2}$/.test(dateInput.value)) {
      setDate(dateInput.value);
      dateMenu.classList.add('hidden');
    }
  });
  document.getElementById('date-today').addEventListener('click', () => { setDate(dayKey(new Date())); dateMenu.classList.add('hidden'); });
  document.getElementById('date-clear').addEventListener('click', () => { setDate(''); dateMenu.classList.add('hidden'); });
  dateMenu.addEventListener('click', (e) => e.stopPropagation());
}

// ================== OKNO MODALNE ==================
function openModal(content) {
  closeModalContent();
  document.getElementById('modal-content').replaceChildren(content);
  document.getElementById('modal').classList.remove('hidden');
}

function closeModalContent() {
  clearInterval(state.detailsTimer);
  state.detailsTimer = null;
  for (const m of state.modalMaps) m.remove();
  state.modalMaps = [];
}

function closeModal() {
  closeModalContent();
  document.getElementById('modal').classList.add('hidden');
  document.getElementById('modal-content').replaceChildren();
  state.pendingAction = null;
  // jeśli w adresie były szczegóły wydarzenia, wracamy do widoku bazowego
  if (location.hash.startsWith('#/event/')) {
    location.hash = state.base === 'profile' ? '#/profile' : '#/';
  }
}

function showErrors(box, err) {
  box.replaceChildren();
  const messages = err.errors && err.errors.length ? err.errors : [err.message];
  box.append(el('ul', {}, messages.map((m) => el('li', {}, m))));
  box.classList.remove('hidden');
}

// ================== LOGOWANIE I REJESTRACJA ==================
function openLogin() {
  const errors = el('div', { class: 'errors hidden' });
  const email = el('input', { type: 'email', required: true, maxlength: 100, autocomplete: 'email' });
  const password = el('input', { type: 'password', required: true, maxlength: 72, autocomplete: 'current-password' });
  const submit = el('button', { class: 'btn btn-orange', type: 'submit' }, 'Zaloguj się');
  const pending = state.pendingAction;

  const form = el('form', { class: 'form' },
    el('h2', {}, 'Logowanie'),
    errors,
    el('label', {}, 'E-mail', email),
    el('label', {}, 'Hasło', password),
    submit,
    el('p', { class: 'switch-link' }, 'Nie masz konta? ',
      el('a', { href: '#', onclick: (e) => { e.preventDefault(); state.pendingAction = pending; openRegister(); } }, 'Zarejestruj się'))
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    try {
      const result = await api.login({ email: email.value, password: password.value });
      await afterLogin(result, pending);
    } catch (err) {
      showErrors(errors, err);
      submit.disabled = false;
    }
  });

  openModal(form);
  state.pendingAction = pending;
  email.focus();
}

function openRegister() {
  const errors = el('div', { class: 'errors hidden' });
  const username = el('input', { type: 'text', required: true, minlength: 3, maxlength: 30, autocomplete: 'username' });
  const email = el('input', { type: 'email', required: true, maxlength: 100, autocomplete: 'email' });
  const password = el('input', { type: 'password', required: true, minlength: 8, maxlength: 72, autocomplete: 'new-password' });
  const password2 = el('input', { type: 'password', required: true, minlength: 8, maxlength: 72, autocomplete: 'new-password' });
  const submit = el('button', { class: 'btn btn-orange', type: 'submit' }, 'Załóż konto');
  const pending = state.pendingAction;

  const form = el('form', { class: 'form' },
    el('h2', {}, 'Rejestracja'),
    errors,
    el('label', {}, 'Nazwa użytkownika', username),
    el('label', {}, 'E-mail', email),
    el('label', {}, 'Hasło', el('span', { class: 'hint' }, 'Min. 8 znaków, co najmniej jedna litera i cyfra'), password),
    el('label', {}, 'Powtórz hasło', password2),
    submit,
    el('p', { class: 'switch-link' }, 'Masz już konto? ',
      el('a', { href: '#', onclick: (e) => { e.preventDefault(); state.pendingAction = pending; openLogin(); } }, 'Zaloguj się'))
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (password.value !== password2.value) {
      showErrors(errors, { message: 'Hasła nie są takie same.' });
      return;
    }
    submit.disabled = true;
    try {
      await api.register({ username: username.value, email: email.value, password: password.value });
      // po rejestracji od razu logujemy użytkownika
      const result = await api.login({ email: email.value, password: password.value });
      toast('Konto zostało utworzone. Witaj, ' + result.user.username + '!');
      await afterLogin(result, pending);
    } catch (err) {
      showErrors(errors, err);
      submit.disabled = false;
    }
  });

  openModal(form);
  state.pendingAction = pending;
  username.focus();
}

async function afterLogin(result, pending) {
  saveLogin(result.token, result.user);
  state.user = result.user;
  updateHeader();
  state.pendingAction = null;
  document.getElementById('modal').classList.add('hidden');
  closeModalContent();
  await loadMyEvents();
  await loadEvents(true);
  if (pending) {
    await pending();
  } else if (state.base === 'profile' || location.hash === '#/profile') {
    showProfile();
  }
}

function logout() {
  clearLogin();
  state.user = null;
  state.myEvents = { organized: [], joined: [] };
  state.myEventIds = new Set();
  updateHeader();
  renderBell();
  location.hash = '#/';
  loadEvents(true);
  toast('Wylogowano.');
}

function updateHeader() {
  const profileBtn = document.getElementById('profile-btn');
  profileBtn.classList.toggle('logged', !!state.user);
  profileBtn.title = state.user ? 'Profil: ' + state.user.username : 'Zaloguj się';
}

// ================== FORMULARZ WYDARZENIA ==================
function openEventForm(event = null) {
  if (!state.user) {
    state.pendingAction = () => openEventForm(event);
    toast('Zaloguj się, aby dodać wydarzenie.');
    openLogin();
    return;
  }

  const isEdit = !!event;
  const errors = el('div', { class: 'errors hidden' });
  const title = el('input', { type: 'text', required: true, minlength: 3, maxlength: 100, value: event ? event.title : '' });
  const sport = el('select', { required: true }, SPORTS.map((s) => el('option', { value: s.name }, s.emoji + ' ' + s.name)));
  const dateTime = el('input', { type: 'datetime-local', required: true, min: toLocalInput(new Date().toISOString()) });
  const place = el('input', { type: 'text', required: true, minlength: 3, maxlength: 150, placeholder: 'np. Orlik przy SP 12, ul. Wiejska 45A', value: event ? event.location_name : '' });
  const players = el('input', { type: 'number', required: true, min: 2, max: 50, step: 1, value: event ? event.max_players : 10 });
  const level = el('select', { required: true }, LEVELS.map((l) => el('option', { value: l }, l)));
  const description = el('textarea', { maxlength: 1000, placeholder: 'Dodatkowe informacje, np. kto przynosi piłkę' });
  const pointInfo = el('span', { class: 'hint' }, 'Kliknij na mapie, aby zaznaczyć miejsce zbiórki.');
  const mapBox = el('div', { class: 'form-map' });
  const submit = el('button', { class: 'btn btn-orange', type: 'submit' }, isEdit ? 'Zapisz zmiany' : 'Opublikuj ogłoszenie');

  if (event) {
    sport.value = event.sport_type;
    dateTime.value = toLocalInput(event.date_time);
    level.value = event.skill_level;
    description.value = event.description;
  }

  let point = event ? { lat: event.latitude, lng: event.longitude } : null;

  const form = el('form', { class: 'form', novalidate: true },
    el('h2', {}, isEdit ? 'Edycja ogłoszenia' : 'Nowe wydarzenie'),
    errors,
    el('label', {}, 'Tytuł', title),
    el('div', { class: 'row' },
      el('label', {}, 'Dyscyplina', sport),
      el('label', {}, 'Poziom', level)
    ),
    el('div', { class: 'row' },
      el('label', {}, 'Data i godzina', dateTime),
      el('label', {}, 'Limit graczy', players)
    ),
    el('label', {}, 'Miejsce (nazwa Orlika, hali, adres)', place),
    el('div', {}, pointInfo, mapBox),
    el('label', {}, 'Opis (opcjonalnie)', description),
    submit
  );

  openModal(form);

  const small = createSmallMap(mapBox, point ? point.lat : BIALYSTOK[0], point ? point.lng : BIALYSTOK[1], point ? 16 : 12);
  let marker = null;
  const setPoint = (lat, lng) => {
    point = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    if (marker) marker.setLatLng([lat, lng]);
    else if (small) marker = L.marker([lat, lng]).addTo(small);
    pointInfo.textContent = '✔ Miejsce zaznaczone. Kliknij ponownie, aby je zmienić.';
  };
  if (point) setPoint(point.lat, point.lng);
  if (small) small.on('click', (e) => setPoint(e.latlng.lat, e.latlng.lng));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    // walidacja po stronie przeglądarki (serwer i tak sprawdza wszystko jeszcze raz)
    const problems = [];
    if (title.value.trim().length < 3) problems.push('Tytuł musi mieć co najmniej 3 znaki.');
    const date = new Date(dateTime.value);
    if (!dateTime.value || isNaN(date.getTime())) problems.push('Podaj datę i godzinę.');
    else if (date <= new Date()) problems.push('Data wydarzenia musi być w przyszłości.');
    if (place.value.trim().length < 3) problems.push('Podaj nazwę miejsca (min. 3 znaki).');
    const max = Number(players.value);
    if (!Number.isInteger(max) || max < 2 || max > 50) problems.push('Limit graczy: liczba całkowita od 2 do 50.');
    if (!point) problems.push('Zaznacz miejsce na mapie.');
    else if (point.lat < AREA.minLat || point.lat > AREA.maxLat || point.lng < AREA.minLng || point.lng > AREA.maxLng) {
      problems.push('Miejsce musi być w Białymstoku lub okolicy.');
    }
    if (problems.length) {
      showErrors(errors, { errors: problems });
      errors.scrollIntoView({ block: 'nearest' });
      return;
    }

    const data = {
      title: title.value.trim(),
      sport_type: sport.value,
      date_time: date.toISOString(),
      location_name: place.value.trim(),
      latitude: point.lat,
      longitude: point.lng,
      max_players: max,
      skill_level: level.value,
      description: description.value.trim()
    };

    submit.disabled = true;
    try {
      const saved = isEdit ? await api.updateEvent(event.id, data) : await api.createEvent(data);
      toast(isEdit ? 'Zapisano zmiany.' : 'Ogłoszenie zostało dodane!');
      document.getElementById('modal').classList.add('hidden');
      closeModalContent();
      await refreshAll();
      openDetails(saved.id);
    } catch (err) {
      showErrors(errors, err);
      errors.scrollIntoView({ block: 'nearest' });
      submit.disabled = false;
    }
  });

  title.focus();
}

// ================== SZCZEGÓŁY WYDARZENIA ==================
function openDetails(id) {
  const target = '#/event/' + id;
  if (location.hash !== target) {
    location.hash = target; // obsłuży to router
  } else {
    showDetails(id);
  }
}

async function showDetails(id) {
  let event;
  try {
    event = decorate(await api.getEvent(id));
  } catch (err) {
    toast(err.status === 404 ? 'To wydarzenie nie istnieje lub zostało usunięte.' : err.message, true);
    location.hash = state.base === 'profile' ? '#/profile' : '#/';
    return;
  }
  // użytkownik mógł w międzyczasie przejść gdzie indziej
  if (location.hash !== '#/event/' + id) return;

  const counter = el('span', { class: 'counter' });
  const statusBadge = el('span', { class: 'status' });
  const participantsList = el('ul', { class: 'participants' });
  const buttons = el('div', { class: 'details-buttons' });
  const mapBox = el('div', { class: 'details-map' });

  // aktualizacja części, które zmieniają się "na żywo"
  const update = (ev) => {
    counter.textContent = `${ev.free_slots} z ${ev.max_players}`;
    statusBadge.className = 'status ' + statusClass(ev.status);
    statusBadge.textContent = ev.status;
    participantsList.replaceChildren(...ev.participants.map((p) =>
      el('li', { class: p.id === ev.author_id ? 'author' : '' }, p.username + (p.id === ev.author_id ? ' (organizator)' : ''))
    ));
    buttons.replaceChildren(actionButton(ev, reload));
    if (ev.is_author) {
      buttons.append(el('button', { class: 'btn btn-danger', onclick: () => deleteEvent(ev) }, 'Usuń'));
    }
    buttons.append(el('button', { class: 'btn btn-navy', onclick: () => shareEvent(ev) }, 'Udostępnij'));
  };

  const reload = async () => {
    try {
      const fresh = decorate(await api.getEvent(id));
      update(fresh);
    } catch (err) {
      if (err.status === 404) {
        toast('To wydarzenie zostało usunięte.', true);
        closeModal();
      }
    }
  };

  const content = el('div', { class: 'details' },
    el('h2', {}, sportEmoji(event.sport_type) + ' ' + event.title),
    el('p', {}, el('b', {}, event.sport_type), ' · ', event.skill_level, statusBadge),
    el('p', {}, '🕒 ', formatDate(event.date_time)),
    el('p', {}, '📍 ', event.location_name),
    el('p', {}, '👤 Organizator: ', event.author_name),
    event.description ? el('p', { class: 'desc' }, event.description) : null,
    mapBox,
    el('p', {}, 'Wolne miejsca: ', counter),
    el('b', {}, 'Zapisani gracze:'),
    participantsList,
    buttons
  );

  openModal(content);
  update(event);

  const small = createSmallMap(mapBox, event.latitude, event.longitude, 16);
  if (small) L.marker([event.latitude, event.longitude]).addTo(small);

  // licznik wolnych miejsc na żywo - odświeżanie co 5 sekund
  state.detailsTimer = setInterval(() => {
    if (!document.hidden) reload();
  }, 5000);
}

async function deleteEvent(event) {
  if (!confirm(`Usunąć ogłoszenie "${event.title}"? Tej operacji nie można cofnąć.`)) return;
  try {
    await api.deleteEvent(event.id);
    toast('Ogłoszenie zostało usunięte.');
    closeModal();
    await refreshAll();
  } catch (err) {
    toast(err.message, true);
  }
}

// ================== PROFIL ==================
async function loadMyEvents() {
  if (!state.user) return;
  try {
    // GET /api/auth/me zwraca dane użytkownika i jego mecze
    const me = await api.me();
    state.myEventIds = new Set([...me.organized_events, ...me.joined_events].map((e) => e.id));
    state.myEvents = {
      organized: me.organized_events.map(decorate),
      joined: me.joined_events.map(decorate)
    };
  } catch (err) {
    state.myEvents = { organized: [], joined: [] };
    state.myEventIds = new Set();
  }
  renderBell();
}

function showProfile() {
  if (!state.user) {
    state.pendingAction = () => { location.hash = '#/profile'; showProfile(); };
    openLogin();
    location.hash = '#/';
    return;
  }
  state.base = 'profile';
  document.getElementById('main-view').classList.add('hidden');
  document.getElementById('profile-view').classList.remove('hidden');
  renderProfile();
  loadMyEvents().then(() => { if (state.base === 'profile') renderProfile(); });
}

function showMain() {
  state.base = 'main';
  document.getElementById('profile-view').classList.add('hidden');
  document.getElementById('main-view').classList.remove('hidden');
  if (map) setTimeout(() => map.invalidateSize(), 0);
}

function miniEvent(event) {
  return el('div', { class: 'mini', onclick: () => openDetails(event.id) },
    el('span', { class: 'emoji' }, sportEmoji(event.sport_type)),
    el('div', { class: 'grow' },
      el('b', {}, event.title),
      el('small', {}, formatDate(event.date_time) + ' · ' + event.location_name)
    ),
    el('span', { class: 'status ' + statusClass(event.status) }, event.status),
    el('small', {}, `${event.players}/${event.max_players}`)
  );
}

function renderProfile() {
  const view = document.getElementById('profile-view');
  if (!state.user) return;
  const { organized, joined } = state.myEvents;
  const all = [...organized, ...joined];

  const filterDay = (list) => state.selectedDay
    ? list.filter((e) => dayKey(new Date(e.date_time)) === state.selectedDay)
    : list;

  const section = (titleText, list, emptyText) => el('div', {},
    el('h3', {}, `${titleText} (${filterDay(list).length})`),
    filterDay(list).length
      ? el('div', { class: 'mini-list' }, filterDay(list).map(miniEvent))
      : el('p', { class: 'hint' }, emptyText)
  );

  view.replaceChildren(
    el('div', { class: 'profile-head' },
      el('button', { class: 'btn btn-light btn-small', onclick: () => { location.hash = '#/'; } }, '← Wróć do listy'),
      el('div', {},
        el('h2', {}, state.user.username),
        el('span', { class: 'muted' }, state.user.email)
      ),
      el('button', { class: 'btn btn-navy btn-small logout-btn', onclick: logout }, 'Wyloguj')
    ),
    el('div', { class: 'profile-grid' },
      renderCalendar(all),
      el('div', { class: 'profile-lists' },
        state.selectedDay
          ? el('p', {}, 'Wydarzenia z dnia ' + new Date(state.selectedDay + 'T12:00').toLocaleDateString('pl-PL') + ' ',
            el('button', { class: 'btn btn-light btn-small', onclick: () => { state.selectedDay = null; renderProfile(); } }, 'Pokaż wszystkie'))
          : null,
        section('Moje rozgrywki (organizator)', organized, 'Nie zorganizowałeś jeszcze żadnego meczu.'),
        section('Mecze, do których dołączyłem', joined, 'Nie dołączyłeś jeszcze do żadnego meczu.')
      )
    )
  );
}

function renderCalendar(events) {
  const month = state.calendarMonth;
  const year = month.getFullYear();
  const m = month.getMonth();
  const days = new Set(events.map((e) => dayKey(new Date(e.date_time))));
  const todayKey = dayKey(new Date());

  const grid = el('div', { class: 'cal-grid' },
    ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'].map((d) => el('div', { class: 'dow' }, d)));

  const first = new Date(year, m, 1);
  const offset = (first.getDay() + 6) % 7; // poniedziałek jako pierwszy dzień
  for (let i = 0; i < offset; i++) grid.append(el('div', { class: 'cal-day other' }));

  const daysInMonth = new Date(year, m + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const key = dayKey(new Date(year, m, d));
    const classes = ['cal-day'];
    if (key === todayKey) classes.push('today');
    if (days.has(key)) classes.push('has-event');
    if (key === state.selectedDay) classes.push('selected');
    const cell = el('div', { class: classes.join(' '), title: days.has(key) ? 'Masz wydarzenie' : '' }, d);
    if (days.has(key)) {
      cell.addEventListener('click', () => {
        state.selectedDay = state.selectedDay === key ? null : key;
        renderProfile();
      });
    }
    grid.append(cell);
  }

  const changeMonth = (delta) => {
    state.calendarMonth = new Date(year, m + delta, 1);
    renderProfile();
  };

  return el('div', { class: 'calendar' },
    el('div', { class: 'cal-head' },
      el('button', { onclick: () => changeMonth(-1), 'aria-label': 'Poprzedni miesiąc' }, '‹'),
      first.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' }),
      el('button', { onclick: () => changeMonth(1), 'aria-label': 'Następny miesiąc' }, '›')
    ),
    grid
  );
}

// ================== POWIADOMIENIA (dzwonek) ==================
function upcomingEvents() {
  const now = Date.now();
  const week = 7 * 24 * 60 * 60 * 1000;
  return [...state.myEvents.organized, ...state.myEvents.joined]
    .filter((e) => {
      const t = new Date(e.date_time).getTime();
      return t > now && t - now <= week;
    })
    .sort((a, b) => new Date(a.date_time) - new Date(b.date_time));
}

function renderBell() {
  const badge = document.getElementById('bell-badge');
  const list = state.user ? upcomingEvents() : [];
  badge.textContent = list.length;
  badge.classList.toggle('hidden', list.length === 0);

  const menu = document.getElementById('bell-menu');
  menu.replaceChildren(el('h4', {}, 'Nadchodzące mecze (7 dni)'));
  if (!state.user) {
    menu.append(el('p', { class: 'hint' }, 'Zaloguj się, aby widzieć swoje mecze.'));
  } else if (list.length === 0) {
    menu.append(el('p', { class: 'hint' }, 'Brak meczów w najbliższym tygodniu.'));
  } else {
    for (const e of list) {
      menu.append(el('div', { class: 'notif', onclick: () => { menu.classList.add('hidden'); openDetails(e.id); } },
        sportEmoji(e.sport_type) + ' ' + e.title,
        el('small', {}, formatDate(e.date_time) + ' · ' + e.location_name)));
    }
  }
}

// ================== ROUTER ==================
function router() {
  const hash = location.hash || '#/';
  const eventMatch = /^#\/event\/(\d{1,9})$/.exec(hash);

  if (eventMatch) {
    // szczegóły otwierają się nad aktualnym widokiem
    showDetails(Number(eventMatch[1]));
    return;
  }

  // inne adresy zamykają okno szczegółów
  if (!document.getElementById('modal').classList.contains('hidden') && state.detailsTimer) {
    closeModalContent();
    document.getElementById('modal').classList.add('hidden');
  }

  if (hash === '#/profile') {
    showProfile();
  } else {
    showMain();
  }
}

// ================== START ==================
function initHeader() {
  document.getElementById('create-btn').addEventListener('click', () => openEventForm());
  document.getElementById('profile-btn').addEventListener('click', () => {
    if (state.user) location.hash = '#/profile';
    else openLogin();
  });

  const bellMenu = document.getElementById('bell-menu');
  document.getElementById('bell-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    renderBell();
    bellMenu.classList.toggle('hidden');
  });
  bellMenu.addEventListener('click', (e) => e.stopPropagation());

  // kliknięcie poza menu zamyka je
  document.addEventListener('click', () => {
    bellMenu.classList.add('hidden');
    document.getElementById('date-menu').classList.add('hidden');
  });

  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal').addEventListener('mousedown', (e) => {
    if (e.target.id === 'modal') closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.getElementById('modal').classList.contains('hidden')) closeModal();
  });
}

async function init() {
  // po wygaśnięciu tokena wylogowujemy użytkownika
  setUnauthorizedHandler(() => {
    if (!state.user) return;
    clearLogin();
    state.user = null;
    state.myEvents = { organized: [], joined: [] };
    state.myEventIds = new Set();
    updateHeader();
    renderBell();
    toast('Sesja wygasła. Zaloguj się ponownie.', true);
  });

  initMap();
  initFilters();
  initHeader();
  updateHeader();
  renderBell();

  // sprawdzamy, czy zapisany token jest nadal ważny
  if (getToken()) {
    try {
      const me = await api.me();
      state.user = { id: me.id, username: me.username, email: me.email };
      saveLogin(getToken(), state.user);
      updateHeader();
      await loadMyEvents();
    } catch (err) {
      if (err.status !== 401) state.user = getSavedUser();
    }
  }

  window.addEventListener('hashchange', router);
  router();
  await loadEvents(true);

  // odświeżanie listy (wolne miejsca i statusy) co 15 sekund
  setInterval(() => {
    if (!document.hidden && state.base === 'main') loadEvents();
  }, 15000);
  setInterval(() => {
    if (!document.hidden && state.user) loadMyEvents();
  }, 60000);
}

init();
