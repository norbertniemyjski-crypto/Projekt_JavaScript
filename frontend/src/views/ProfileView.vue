<script setup>
import { ref, computed, onMounted } from 'vue'
import { useAuth } from '../composables/useAuth.js'
import { sportIcon, formatDate, dayKey } from '../utils/format.js'
import CalendarMonth from '../components/CalendarMonth.vue'
import AppAlert from '../components/AppAlert.vue'

const { fetchProfile } = useAuth()

const profile = ref(null)
const isLoading = ref(true)
const error = ref('')
const selectedDay = ref('')

const allEvents = computed(() =>
  profile.value ? [...profile.value.organized_events, ...profile.value.joined_events] : []
)

// po kliknięciu dnia w kalendarzu pokazujemy tylko mecze z tego dnia
function filterByDay(list) {
  if (!selectedDay.value) return list
  return list.filter((e) => dayKey(new Date(e.date_time)) === selectedDay.value)
}

const organized = computed(() => (profile.value ? filterByDay(profile.value.organized_events) : []))
const joined = computed(() => (profile.value ? filterByDay(profile.value.joined_events) : []))

onMounted(async () => {
  try {
    profile.value = await fetchProfile()
  } catch (e) {
    error.value = e.message
  } finally {
    isLoading.value = false
  }
})
</script>

<template>
  <div class="narrow wide">
    <p v-if="isLoading" class="empty">Ładowanie profilu...</p>
    <AppAlert v-else-if="error" type="error">{{ error }}</AppAlert>

    <template v-else>
      <h1>{{ profile.username }}</h1>
      <p class="hint">{{ profile.email }}</p>

      <div class="profile-grid">
        <CalendarMonth :events="allEvents" :selected-day="selectedDay" @select-day="selectedDay = $event" />

        <div>
          <p v-if="selectedDay">
            Mecze z dnia {{ new Date(selectedDay).toLocaleDateString('pl-PL') }}
            <button class="btn btn-light btn-small" @click="selectedDay = ''">Pokaż wszystkie</button>
          </p>

          <h2>Moje rozgrywki ({{ organized.length }})</h2>
          <p v-if="organized.length === 0" class="hint">Brak zorganizowanych meczów.</p>
          <router-link v-for="event in organized" :key="event.id" :to="`/events/${event.id}`" class="mini">
            <span class="mini-icon">{{ sportIcon(event.sport_type) }}</span>
            <span class="mini-text">
              <strong>{{ event.title }}</strong>
              <small>{{ formatDate(event.date_time) }} · {{ event.location_name }}</small>
            </span>
            <span>{{ event.players }}/{{ event.max_players }}</span>
          </router-link>

          <h2>Mecze, do których dołączyłem ({{ joined.length }})</h2>
          <p v-if="joined.length === 0" class="hint">Nie dołączyłeś jeszcze do żadnego meczu.</p>
          <router-link v-for="event in joined" :key="event.id" :to="`/events/${event.id}`" class="mini">
            <span class="mini-icon">{{ sportIcon(event.sport_type) }}</span>
            <span class="mini-text">
              <strong>{{ event.title }}</strong>
              <small>{{ formatDate(event.date_time) }} · {{ event.location_name }}</small>
            </span>
            <span>{{ event.players }}/{{ event.max_players }}</span>
          </router-link>
        </div>
      </div>
    </template>
  </div>
</template>
