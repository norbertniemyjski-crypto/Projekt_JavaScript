<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEvents } from '../composables/useEvents.js'
import { useAuth } from '../composables/useAuth.js'
import { SPORTS, LEVELS, AREA, toInputDate } from '../utils/format.js'
import LocationPicker from '../components/LocationPicker.vue'
import AppAlert from '../components/AppAlert.vue'

const route = useRoute()
const router = useRouter()
const { fetchEvent, createEvent, updateEvent } = useEvents()
const { user } = useAuth()

// ten sam formularz służy do dodawania (/events/new) i edycji (/events/:id/edit)
const isEdit = computed(() => route.name === 'eventEdit')

const form = ref({
  title: '',
  sport_type: 'Piłka nożna',
  date_time: '',
  location_name: '',
  point: null,
  max_players: 10,
  skill_level: 'Dowolny',
  description: ''
})

const errors = ref({})        // błędy przy poszczególnych polach
const serverErrors = ref([])  // błędy zwrócone przez API
const isLoading = ref(false)
const isSaving = ref(false)
const loadError = ref('')

// najwcześniejsza data do wyboru w kalendarzu - teraz
const minDate = toInputDate(new Date().toISOString())

onMounted(async () => {
  if (!isEdit.value) return

  isLoading.value = true
  try {
    const event = await fetchEvent(route.params.id)
    if (event.author_id !== user.value.id) {
      loadError.value = 'Tylko autor może edytować to ogłoszenie.'
      return
    }
    form.value = {
      title: event.title,
      sport_type: event.sport_type,
      date_time: toInputDate(event.date_time),
      location_name: event.location_name,
      point: { lat: event.latitude, lng: event.longitude },
      max_players: event.max_players,
      skill_level: event.skill_level,
      description: event.description
    }
  } catch (e) {
    loadError.value = e.message
  } finally {
    isLoading.value = false
  }
})

// Walidacja w przeglądarce - te same zasady co w backendzie
function validate() {
  const f = form.value
  const result = {}

  if (f.title.trim().length < 3 || f.title.trim().length > 100) {
    result.title = 'Tytuł musi mieć od 3 do 100 znaków.'
  }
  if (!f.date_time) {
    result.date_time = 'Podaj datę i godzinę.'
  } else if (new Date(f.date_time) <= new Date()) {
    result.date_time = 'Data musi być w przyszłości.'
  }
  if (f.location_name.trim().length < 3 || f.location_name.trim().length > 150) {
    result.location_name = 'Nazwa miejsca musi mieć od 3 do 150 znaków.'
  }
  if (!f.point) {
    result.point = 'Kliknij na mapie, aby zaznaczyć miejsce.'
  } else if (f.point.lat < AREA.minLat || f.point.lat > AREA.maxLat || f.point.lng < AREA.minLng || f.point.lng > AREA.maxLng) {
    result.point = 'Miejsce musi być w Białymstoku lub okolicy.'
  }
  if (!Number.isInteger(f.max_players) || f.max_players < 2 || f.max_players > 50) {
    result.max_players = 'Limit graczy to liczba całkowita od 2 do 50.'
  }
  if (f.description.length > 1000) {
    result.description = 'Opis może mieć maksymalnie 1000 znaków.'
  }

  errors.value = result
  return Object.keys(result).length === 0
}

async function submit() {
  serverErrors.value = []
  if (!validate()) return

  const f = form.value
  const eventData = {
    title: f.title.trim(),
    sport_type: f.sport_type,
    date_time: new Date(f.date_time).toISOString(),
    location_name: f.location_name.trim(),
    latitude: f.point.lat,
    longitude: f.point.lng,
    max_players: f.max_players,
    skill_level: f.skill_level,
    description: f.description.trim()
  }

  isSaving.value = true
  try {
    const saved = isEdit.value
      ? await updateEvent(route.params.id, eventData)
      : await createEvent(eventData)
    router.push(`/events/${saved.id}`)
  } catch (e) {
    serverErrors.value = e.errors.length > 0 ? e.errors : [e.message]
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <div class="narrow">
    <h1>{{ isEdit ? 'Edycja ogłoszenia' : 'Nowe wydarzenie' }}</h1>

    <p v-if="isLoading" class="empty">Ładowanie...</p>
    <AppAlert v-else-if="loadError" type="error">{{ loadError }}</AppAlert>

    <form v-else class="form" novalidate @submit.prevent="submit">
      <AppAlert v-if="serverErrors.length > 0" type="error">
        <ul>
          <li v-for="err in serverErrors" :key="err">{{ err }}</li>
        </ul>
      </AppAlert>

      <label>
        Tytuł
        <input v-model="form.title" type="text" maxlength="100" placeholder="np. Wieczorna piłka na Orliku">
        <span v-if="errors.title" class="field-error">{{ errors.title }}</span>
      </label>

      <div class="row">
        <label>
          Dyscyplina
          <select v-model="form.sport_type">
            <option v-for="sport in SPORTS" :key="sport.name" :value="sport.name">
              {{ sport.icon }} {{ sport.name }}
            </option>
          </select>
        </label>
        <label>
          Poziom
          <select v-model="form.skill_level">
            <option v-for="level in LEVELS" :key="level" :value="level">{{ level }}</option>
          </select>
        </label>
      </div>

      <div class="row">
        <label>
          Data i godzina
          <input v-model="form.date_time" type="datetime-local" :min="minDate">
          <span v-if="errors.date_time" class="field-error">{{ errors.date_time }}</span>
        </label>
        <label>
          Limit graczy
          <input v-model.number="form.max_players" type="number" min="2" max="50">
          <span v-if="errors.max_players" class="field-error">{{ errors.max_players }}</span>
        </label>
      </div>

      <label>
        Miejsce (nazwa Orlika, hali lub adres)
        <input v-model="form.location_name" type="text" maxlength="150" placeholder="np. Orlik, ul. Wiejska 45A">
        <span v-if="errors.location_name" class="field-error">{{ errors.location_name }}</span>
      </label>

      <div>
        <span class="hint">
          {{ form.point ? '✔ Miejsce zaznaczone. Kliknij ponownie, aby je zmienić.' : 'Kliknij na mapie, aby zaznaczyć miejsce zbiórki.' }}
        </span>
        <LocationPicker v-model="form.point" />
        <span v-if="errors.point" class="field-error">{{ errors.point }}</span>
      </div>

      <label>
        Opis (opcjonalnie)
        <textarea v-model="form.description" maxlength="1000" rows="3"></textarea>
        <span v-if="errors.description" class="field-error">{{ errors.description }}</span>
      </label>

      <button type="submit" class="btn btn-orange" :disabled="isSaving">
        {{ isSaving ? 'Zapisywanie...' : (isEdit ? 'Zapisz zmiany' : 'Opublikuj ogłoszenie') }}
      </button>
    </form>
  </div>
</template>
