<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'
import AppAlert from '../components/AppAlert.vue'

const route = useRoute()
const router = useRouter()
const { login } = useAuth()

const email = ref('')
const password = ref('')
const error = ref('')
const isSending = ref(false)

async function submit() {
  error.value = ''
  if (!email.value.trim() || !password.value) {
    error.value = 'Podaj e-mail i hasło.'
    return
  }
  isSending.value = true
  try {
    await login(email.value.trim(), password.value)
    // wracamy tam, skąd przyszedł użytkownik (np. formularz dodawania)
    router.push(route.query.redirect || '/')
  } catch (e) {
    error.value = e.message
  } finally {
    isSending.value = false
  }
}
</script>

<template>
  <div class="narrow small">
    <h1>Logowanie</h1>
    <form class="form" novalidate @submit.prevent="submit">
      <AppAlert v-if="error" type="error">{{ error }}</AppAlert>
      <label>
        E-mail
        <input v-model="email" type="email" autocomplete="email">
      </label>
      <label>
        Hasło
        <input v-model="password" type="password" autocomplete="current-password">
      </label>
      <button type="submit" class="btn btn-orange" :disabled="isSending">
        {{ isSending ? 'Logowanie...' : 'Zaloguj się' }}
      </button>
      <p class="switch-link">
        Nie masz konta?
        <router-link :to="{ name: 'register', query: route.query }">Zarejestruj się</router-link>
      </p>
    </form>
  </div>
</template>
