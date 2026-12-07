<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEvents } from '../composables/useEvents.js'
import { useAuth } from '../composables/useAuth.js'
import FilterBar from '../components/FilterBar.vue'
import EventCard from '../components/EventCard.vue'
import EventMap from '../components/EventMap.vue'
import AppAlert from '../components/AppAlert.vue'

const route = useRoute()
const router = useRouter()
const { events, isLoading, error, fetchEvents, joinEvent, leaveEvent } = useEvents()
const { user, isLoggedIn, fetchProfile } = useAuth()

const selectedId = ref(null)
const myEventIds = ref([])   // mecze, na które zalogowany użytkownik jest zapisany
const busyId = ref(null)     // id meczu, przy którym trwa zapis/rezygnacja
const message = ref('')
const actionError = ref('')

// Filtry trzymamy w adresie strony (?sport=...&sort=...), więc można je udostępnić linkiem
const filters = computed(() => ({
  q: route.query.q || '',
  sport: route.query.sport || '',
  level: route.query.level || '',
  sort: route.query.sort || 'date',
  onlyFree: route.query.only_free === 'true',
  date: route.query.date || ''
}))

function changeFilters(change) {
  const query = { ...route.query }
  if ('sport' in change) query.sport = change.sport || undefined
  if ('level' in change) query.level = change.level || undefined
  if ('sort' in change) query.sort = change.sort === 'date' ? undefined : change.sort
  if ('onlyFree' in change) query.only_free = change.onlyFree ? 'true' : undefined
  if ('date' in change) query.date = change.date || undefined
  router.push({ query })
}

async function loadEvents() {
  const f = filters.value
  const params = {
    q: f.q,
    sport: f.sport,
    level: f.level,
    sort: f.sort,
    only_free: f.onlyFree ? 'true' : ''
  }
  // wybrany dzień -> zakres od północy do północy (czas lokalny)
  if (f.date) {
    const [year, month, day] = f.date.split('-').map(Number)
    params.date_from = new Date(year, month - 1, day).toISOString()
    params.date_to = new Date(year, month - 1, day + 1).toISOString()
  }
  await fetchEvents(params)
}

async function loadMyEvents() {
  if (!isLoggedIn.value) {
    myEventIds.value = []
    return
  }
  try {
    const profile = await fetchProfile()
    myEventIds.value = [...profile.organized_events, ...profile.joined_events].map((e) => e.id)
  } catch (e) {
    myEventIds.value = []
  }
}

async function refresh() {
  await loadMyEvents()
  await loadEvents()
}

async function onJoin(id) {
  if (!isLoggedIn.value) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  busyId.value = id
  message.value = ''
  actionError.value = ''
  try {
    await joinEvent(id)
    message.value = 'Dołączono do meczu!'
  } catch (e) {
    actionError.value = e.message
  } finally {
    busyId.value = null
  }
  await refresh()
}

async function onLeave(id) {
  if (!confirm('Na pewno chcesz zrezygnować z udziału?')) return
  busyId.value = id
  message.value = ''
  actionError.value = ''
  try {
    await leaveEvent(id)
    message.value = 'Zrezygnowano z udziału.'
  } catch (e) {
    actionError.value = e.message
  } finally {
    busyId.value = null
  }
  await refresh()
}

// zmiana filtrów w adresie -> nowe zapytanie do API
watch(() => route.query, loadEvents)

// licznik wolnych miejsc odświeżany co 15 sekund
let refreshTimer = null

onMounted(() => {
  refresh()
  refreshTimer = setInterval(loadEvents, 15000)
})

onUnmounted(() => {
  clearInterval(refreshTimer)
})
</script>

<template>
  <FilterBar :filters="filters" @change="changeFilters" />

  <div class="content">
    <section class="list-panel">
      <AppAlert v-if="message" type="success">{{ message }}</AppAlert>
      <AppAlert v-if="actionError" type="error">{{ actionError }}</AppAlert>
      <AppAlert v-if="error" type="error">Nie udało się pobrać wydarzeń: {{ error }}</AppAlert>

      <p v-if="isLoading && events.length === 0" class="empty">Ładowanie wydarzeń...</p>
      <p v-else-if="!error && events.length === 0" class="empty">
        Brak wydarzeń spełniających kryteria.
        <router-link to="/events/new">Stwórz własne!</router-link>
      </p>

      <div class="events-list">
        <EventCard
          v-for="event in events"
          :key="event.id"
          :event="event"
          :is-author="isLoggedIn && event.author_id === user.id"
          :is-joined="myEventIds.includes(event.id)"
          :is-selected="event.id === selectedId"
          :is-busy="busyId === event.id"
          @select="selectedId = $event"
          @join="onJoin"
          @leave="onLeave"
        />
      </div>
    </section>

    <EventMap :events="events" :selected-id="selectedId" @select="selectedId = $event" />
  </div>
</template>
