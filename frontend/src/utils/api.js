// Wspólna funkcja do wysyłania zapytań do backendu (REST API).
// Dokleja token JWT i zamienia odpowiedź z błędem na wyjątek.

const TOKEN_KEY = 'zagrajmybia_token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function saveToken(token) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function removeToken() {
  localStorage.removeItem(TOKEN_KEY)
}

export async function apiFetch(url, options = {}) {
  const headers = {}
  if (options.body) {
    headers['Content-Type'] = 'application/json'
  }
  const token = getToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let res
  try {
    res = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    })
  } catch (e) {
    throw new Error('Brak połączenia z serwerem.')
  }

  const data = await res.json().catch(() => null)

  if (!res.ok) {
    const error = new Error(data?.message || `Błąd serwera (${res.status}).`)
    error.status = res.status
    error.errors = data?.errors || []
    throw error
  }
  return data
}
