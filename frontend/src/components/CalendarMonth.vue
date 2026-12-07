<script setup>
import { ref, computed } from 'vue'
import { dayKey } from '../utils/format.js'

const props = defineProps({
  events: { type: Array, default: () => [] },
  selectedDay: { type: String, default: '' }
})
const emit = defineEmits(['select-day'])

const WEEK_DAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd']
const current = ref(new Date())

const monthName = computed(() =>
  current.value.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })
)

// dni, w których użytkownik ma mecz
const eventDays = computed(() => props.events.map((e) => dayKey(new Date(e.date_time))))

const days = computed(() => {
  const year = current.value.getFullYear()
  const month = current.value.getMonth()
  const firstDay = new Date(year, month, 1)
  const emptyCells = (firstDay.getDay() + 6) % 7 // poniedziałek jako pierwszy dzień
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const result = []
  for (let i = 0; i < emptyCells; i++) {
    result.push(null)
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const key = dayKey(new Date(year, month, d))
    result.push({ number: d, key, hasEvent: eventDays.value.includes(key) })
  }
  return result
})

function changeMonth(step) {
  const d = current.value
  current.value = new Date(d.getFullYear(), d.getMonth() + step, 1)
}

function selectDay(day) {
  if (day.hasEvent) {
    emit('select-day', props.selectedDay === day.key ? '' : day.key)
  }
}
</script>

<template>
  <div class="calendar">
    <div class="calendar-head">
      <button aria-label="Poprzedni miesiąc" @click="changeMonth(-1)">‹</button>
      <span>{{ monthName }}</span>
      <button aria-label="Następny miesiąc" @click="changeMonth(1)">›</button>
    </div>
    <div class="calendar-grid">
      <div v-for="name in WEEK_DAYS" :key="name" class="week-day">{{ name }}</div>
      <template v-for="(day, index) in days" :key="index">
        <div v-if="day === null" class="day empty"></div>
        <div
          v-else
          class="day"
          :class="{ 'has-event': day.hasEvent, today: day.key === dayKey(new Date()), selected: day.key === selectedDay }"
          @click="selectDay(day)"
        >
          {{ day.number }}
        </div>
      </template>
    </div>
  </div>
</template>
