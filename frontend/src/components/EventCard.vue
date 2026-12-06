<script setup>
import { ref, computed } from 'vue'
import { sportIcon, formatDate } from '../utils/format.js'

const props = defineProps({
  event: { type: Object, required: true },
  isAuthor: { type: Boolean, default: false },
  isJoined: { type: Boolean, default: false },
  isSelected: { type: Boolean, default: false },
  isBusy: { type: Boolean, default: false }
})
const emit = defineEmits(['join', 'leave', 'select'])

const copied = ref(false)

const statusClass = computed(() => {
  if (props.event.status === 'Planowane') return 'status-ok'
  if (props.event.status === 'Brak miejsc') return 'status-full'
  return 'status-done'
})

// Kopiujemy link do szczegółów wydarzenia
async function share() {
  const url = `${window.location.origin}/events/${props.event.id}`
  try {
    await navigator.clipboard.writeText(url)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch (e) {
    window.prompt('Skopiuj link:', url)
  }
}
</script>

<template>
  <article class="card" :class="{ selected: isSelected, finished: event.status === 'Zakończone' }" @click="emit('select', event.id)">
    <div class="card-top">
      <span class="card-sport">{{ sportIcon(event.sport_type) }} {{ event.sport_type }}</span>
      <span class="status" :class="statusClass">{{ event.status }}</span>
      <button class="share-btn" title="Kopiuj link" @click.stop="share">🔗</button>
      <span v-if="copied" class="copied">Skopiowano!</span>
    </div>

    <h3 class="card-title">{{ event.title }}</h3>
    <p class="card-info">🕒 {{ formatDate(event.date_time) }}</p>
    <p class="card-info">📍 {{ event.location_name }}</p>

    <div class="card-bottom">
      <span class="players" title="Zapisani / limit">👥 {{ event.players }} / {{ event.max_players }}</span>

      <div class="card-buttons" @click.stop>
        <button v-if="event.status === 'Zakończone'" class="btn btn-light" disabled>Zakończone</button>
        <router-link v-else-if="isAuthor" :to="`/events/${event.id}/edit`" class="btn btn-orange">Edytuj</router-link>
        <button v-else-if="isJoined" class="btn btn-outline" :disabled="isBusy" @click="emit('leave', event.id)">Rezygnuj</button>
        <button v-else-if="event.free_slots === 0" class="btn btn-light" disabled>Brak miejsc</button>
        <button v-else class="btn btn-orange" :disabled="isBusy" @click="emit('join', event.id)">Dołącz</button>

        <router-link :to="`/events/${event.id}`" class="btn btn-navy">Więcej</router-link>
      </div>
    </div>
  </article>
</template>
