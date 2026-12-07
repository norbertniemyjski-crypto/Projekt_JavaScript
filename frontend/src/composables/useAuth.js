// Logowanie, rejestracja i dane zalogowanego użytkownika.
// Stan jest poza funkcją, więc wszystkie komponenty widzą tego samego użytkownika.
import { ref, computed } from 'vue'
import { apiFetch, getToken, saveToken, removeToken } from '../utils/api.js'

const user = ref(null)
const isLoggedIn = computed(() => user.value !== null)

export function useAuth() {
  async function login(email, password) {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email, password }
    })
    saveToken(data.token)
    user.value = data.user
  }

  async function register(username, email, password) {
    await apiFetch('/api/auth/register', {
      method: 'POST',
      body: { username, email, password }
    })
    // po rejestracji od razu logujemy użytkownika
    await login(email, password)
  }

  function logout() {
    removeToken()
    user.value = null
  }

  // Przy starcie aplikacji sprawdzamy, czy zapisany token jest nadal ważny
  async function loadUser() {
    if (!getToken()) return
    try {
      const data = await apiFetch('/api/auth/me')
      user.value = { id: data.id, username: data.username, email: data.email }
    } catch (e) {
      logout()
    }
  }

  // Profil: dane użytkownika razem z jego meczami
  async function fetchProfile() {
    return apiFetch('/api/auth/me')
  }

  return { user, isLoggedIn, login, register, logout, loadUser, fetchProfile }
}
