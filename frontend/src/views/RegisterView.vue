<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'
import AppAlert from '../components/AppAlert.vue'

const route = useRoute()
const router = useRouter()
const { register } = useAuth()

const form = ref({ username: '', email: '', password: '', password2: '' })
const errors = ref([])
const isSending = ref(false)

function validate() {
  const f = form.value
  const result = []
  if (f.username.trim().length < 3 || f.username.trim().length > 30) {
    result.push('Nazwa użytkownika musi mieć od 3 do 30 znaków.')
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) {
    result.push('Podaj poprawny adres e-mail.')
  }
  if (f.password.length < 8) {
    result.push('Hasło musi mieć co najmniej 8 znaków.')
  } else if (!/[A-Za-z]/.test(f.password) || !/[0-9]/.test(f.password)) {
    result.push('Hasło musi zawierać literę i cyfrę.')
  }
  if (f.password !== f.password2) {
    result.push('Hasła nie są takie same.')
  }
  errors.value = result
  return result.length === 0
}

async function submit() {
  if (!validate()) return
  isSending.value = true
  try {
    await register(form.value.username.trim(), form.value.email.trim(), form.value.password)
    router.push(route.query.redirect || '/')
  } catch (e) {
    errors.value = e.errors.length > 0 ? e.errors : [e.message]
  } finally {
    isSending.value = false
  }
}
</script>

<template>
  <div class="narrow small">
    <h1>Rejestracja</h1>
    <form class="form" novalidate @submit.prevent="submit">
      <AppAlert v-if="errors.length > 0" type="error">
        <ul>
          <li v-for="err in errors" :key="err">{{ err }}</li>
        </ul>
      </AppAlert>
      <label>
        Nazwa użytkownika
        <input v-model="form.username" type="text" maxlength="30" autocomplete="username">
      </label>
      <label>
        E-mail
        <input v-model="form.email" type="email" maxlength="100" autocomplete="email">
      </label>
      <label>
        Hasło <span class="hint">min. 8 znaków, litera i cyfra</span>
        <input v-model="form.password" type="password" maxlength="72" autocomplete="new-password">
      </label>
      <label>
        Powtórz hasło
        <input v-model="form.password2" type="password" maxlength="72" autocomplete="new-password">
      </label>
      <button type="submit" class="btn btn-orange" :disabled="isSending">
        {{ isSending ? 'Zakładanie konta...' : 'Załóż konto' }}
      </button>
      <p class="switch-link">
        Masz już konto?
        <router-link :to="{ name: 'login', query: route.query }">Zaloguj się</router-link>
      </p>
    </form>
  </div>
</template>
