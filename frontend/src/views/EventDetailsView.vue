<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEvents } from '../composables/useEvents.js'
import { useAuth } from '../composables/useAuth.js'
import { sportIcon, formatDate } from '../utils/format.js'
import EventMap from '../components/EventMap.vue'
import ParticipantList from '../components/ParticipantList.vue'
import AppAlert from '../components/AppAlert.vue'

const route = useRoute()
const router = useRouter()
const { fetchEvent, joinEvent, leaveEvent, deleteEvent } = useEvents()
const { user, isLoggedIn } = useAuth()

const event = ref(null)
const isLoading = ref(true)
const loadError = ref('')
const actionError = ref('')
const message = ref('')
const isBusy = ref(false)

const isAuthor = computed(() => isLoggedIn.value && event.value && event.value.author_id === user.value.id)
const isJoined = computed(() =>
  isLoggedIn.value && event.value && event.value.participants.some((p) => p.id === user.value.id)
)

async function loadEvent() {
  try {
    event.value = await fetchEvent(route.params.id)
    loadError.value = ''
  } catch (e) {
    loadError.value = e.status === 404 ? 'To wydarzenie nie istnieje lub zostało usunięte.' : e.message
    event.value = null
  } finally {
    isLoading.value = false
  }
}

async function onJoin() {
  if (!isLoggedIn.value) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  isBusy.value = true
  actionError.value = ''
  message.value = ''
  try {
    await joinEvent(event.value.id)
    message.value = 'Dołączono do meczu!'
    await loadEvent()
  } catch (e) {
    actionError.value = e.message
  } finally {
    isBusy.value = false
  }
}

async function onLeave() {
  if (!confirm('Na pewno chcesz zrezygnować z udziału?')) return
  isBusy.value = true
  actionError.value = ''
  message.value = ''
  try {
    await leaveEvent(event.value.id)
    message.value = 'Zrezygnowano z udziału.'
    await loadEvent()
  } catch (e) {
    actionError.value = e.message
  } finally {
    isBusy.value = false
  }
}

async function onDelete() {
  if (!confirm(`Usunąć ogłoszenie "${event.value.title}"?`)) return
  isBusy.value = true
  try {
    await deleteEvent(event.value.id)
    router.push({ name: 'home' })
  } catch (e) {
    actionError.value = e.message
    isBusy.value = false
  }
}

// przejście do innego wydarzenia (zmiana parametru :id) -> ładujemy nowe dane
watch(() => route.params.id, () => {
  isLoading.value = true
  loadEvent()
})

// licznik wolnych miejsc "na żywo" - odświeżanie co 5 sekund
let refreshTimer = null

onMounted(() => {
  loadEvent()
  refreshTimer = setInterval(loadEvent, 5000)
})

onUnmounted(() => {
  clearInterval(refreshTimer)
})
</script>

<template>
  <div class="narrow">
    <router-link to="/" class="back-link">← Wróć do listy</router-link>

    <p v-if="isLoading" class="empty">Ładowanie...</p>
    <AppAlert v-else-if="loadError" type="error">{{ loadError }}</AppAlert>

    <div v-else-if="event" class="details">
      <h1>{{ sportIcon(event.sport_type) }} {{ event.title }}</h1>
      <p class="details-meta">
        {{ event.sport_type }} · {{ event.skill_level }} ·
        <strong>{{ event.status }}</strong>
      </p>

      <AppAlert v-if="message" type="success">{{ message }}</AppAlert>
      <AppAlert v-if="actionError" type="error">{{ actionError }}</AppAlert>

      <p>🕒 {{ formatDate(event.date_time) }}</p>
      <p>📍 {{ event.location_name }}</p>
      <p>👤 Organizator: {{ event.author_name }}</p>
      <p v-if="event.description" class="description">{{ event.description }}</p>

      <EventMap class="details-map" :events="[event]" :zoom="16" />

      <p class="counter">
        Wolne miejsca: <strong>{{ event.free_slots }}</strong> z {{ event.max_players }}
      </p>

      <h2>Zapisani gracze ({{ event.players }})</h2>
      <ParticipantList :participants="event.participants" :author-id="event.author_id" />

      <div class="details-buttons">
        <template v-if="event.status !== 'Zakończone'">
          <template v-if="isAuthor">
            <router-link :to="`/events/${event.id}/edit`" class="btn btn-orange">Edytuj</router-link>
            <button class="btn btn-danger" :disabled="isBusy" @click="onDelete">Usuń</button>
          </template>
          <button v-else-if="isJoined" class="btn btn-outline" :disabled="isBusy" @click="onLeave">Rezygnuj</button>
          <button v-else-if="event.free_slots === 0" class="btn btn-light" disabled>Brak miejsc</button>
          <button v-else class="btn btn-orange" :disabled="isBusy" @click="onJoin">Dołącz</button>
        </template>
        <template v-else>
          <button class="btn btn-light" disabled>Wydarzenie zakończone</button>
          <button v-if="isAuthor" class="btn btn-danger" :disabled="isBusy" @click="onDelete">Usuń</button>
        </template>
      </div>
    </div>
  </div>
</template>
