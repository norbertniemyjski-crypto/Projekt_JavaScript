// Komunikacja z backendem (REST API)

const TOKEN_KEY = 'zagrajmybia_token';
const USER_KEY = 'zagrajmybia_user';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch (e) {
    return null;
  }
}

export function getSavedUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY));
  } catch (e) {
    return null;
  }
}

export function saveLogin(token, user) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch (e) {
    // np. tryb prywatny - wtedy użytkownik będzie musiał logować się ponownie
  }
}

export function clearLogin() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch (e) { /* nic */ }
}

// Błąd z serwera - zawiera status i listę błędów walidacji
export class ApiError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors || [];
  }
}

// Funkcja wywoływana, gdy token wygaśnie (ustawiana w app.js)
let onUnauthorized = () => {};
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

export async function request(method, url, body) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    throw new ApiError(0, 'Brak połączenia z serwerem.');
  }

  if (response.status === 204) return null;

  let data = null;
  try {
    data = await response.json();
  } catch (e) {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && token) {
      onUnauthorized();
    }
    const message = (data && (data.message || data.error)) || 'Wystąpił błąd (' + response.status + ').';
    throw new ApiError(response.status, message, data && data.errors);
  }
  return data;
}

export const api = {
  register: (data) => request('POST', '/api/auth/register', data),
  login: (data) => request('POST', '/api/auth/login', data),
  me: () => request('GET', '/api/auth/me'),

  getEvents: (filters) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== '' && value !== null && value !== undefined) params.append(key, value);
    }
    return request('GET', '/api/events?' + params.toString());
  },
  getEvent: (id) => request('GET', '/api/events/' + encodeURIComponent(id)),
  createEvent: (data) => request('POST', '/api/events', data),
  updateEvent: (id, data) => request('PUT', '/api/events/' + encodeURIComponent(id), data),
  deleteEvent: (id) => request('DELETE', '/api/events/' + encodeURIComponent(id)),
  join: (id) => request('POST', '/api/events/' + encodeURIComponent(id) + '/join'),
  leave: (id) => request('DELETE', '/api/events/' + encodeURIComponent(id) + '/leave')
};
