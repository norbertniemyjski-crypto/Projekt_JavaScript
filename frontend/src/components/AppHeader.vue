<script setup>
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth.js'

const route = useRoute()
const router = useRouter()
const { user, isLoggedIn, logout } = useAuth()

// Wyszukiwarka - fraza trafia do adresu (?q=...), a lista na stronie głównej sama się odświeża
const search = ref(route.query.q || '')
let debounceTimer = null

watch(search, (newValue) => {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    const query = { ...route.query, q: newValue.trim() || undefined }
    router.push({ name: 'home', query })
  }, 300)
})

// gdy fraza zmieni się w adresie (np. przycisk Wstecz), aktualizujemy pole
watch(() => route.query.q, (q) => {
  if ((q || '') !== search.value.trim()) {
    search.value = q || ''
  }
})

function clearSearch() {
  search.value = ''
}

function onLogout() {
  logout()
  router.push({ name: 'home' })
}
</script>

<template>
  <header class="topbar">
    <router-link to="/" class="logo">
      <span class="logo-balls">⚽🏀🎾</span>
      <span class="logo-text">ZAGRAJMY<span>BIA</span></span>
    </router-link>

    <div class="search">
      <span class="search-icon">🔍</span>
      <input v-model="search" type="text" placeholder="Szukaj meczu lub miejsca..." maxlength="100">
      <button v-if="search" class="search-clear" title="Wyczyść" @click="clearSearch">✕</button>
    </div>

    <nav class="topbar-right">
      <template v-if="isLoggedIn">
        <router-link to="/profile" class="profile-link" title="Mój profil">
          <span class="avatar">{{ user.username.charAt(0).toUpperCase() }}</span>
          <span class="profile-name">{{ user.username }}</span>
        </router-link>
        <button class="btn btn-light btn-small" @click="onLogout">Wyloguj</button>
      </template>
      <router-link v-else to="/login" class="btn btn-light btn-small">Zaloguj się</router-link>

      <router-link to="/events/new" class="btn btn-orange btn-small">Stwórz wydarzenie</router-link>
    </nav>
  </header>
</template>
