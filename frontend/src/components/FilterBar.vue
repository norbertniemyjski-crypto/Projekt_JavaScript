<script setup>
import { SPORTS, LEVELS } from '../utils/format.js'

// Filtry przychodzą od rodzica (props), zmiany odsyłamy zdarzeniem (emit)
const props = defineProps({
  filters: { type: Object, required: true }
})
const emit = defineEmits(['change'])

function toggleSport(sportName) {
  emit('change', { sport: props.filters.sport === sportName ? '' : sportName })
}
</script>

<template>
  <div class="filterbar">
    <div class="sports">
      <button
        v-for="sport in SPORTS"
        :key="sport.name"
        class="sport-btn"
        :class="{ active: filters.sport === sport.name }"
        @click="toggleSport(sport.name)"
      >
        <span class="sport-icon">{{ sport.icon }}</span> {{ sport.name }}
      </button>
    </div>

    <div class="filters-right">
      <select :value="filters.level" title="Poziom" @change="emit('change', { level: $event.target.value })">
        <option value="">Każdy poziom</option>
        <option v-for="level in LEVELS" :key="level" :value="level">{{ level }}</option>
      </select>

      <select :value="filters.sort" title="Sortowanie" @change="emit('change', { sort: $event.target.value })">
        <option value="date">Najbliższe</option>
        <option value="-date">Najdalsze</option>
        <option value="-created">Najnowsze ogłoszenia</option>
        <option value="free">Najwięcej wolnych miejsc</option>
        <option value="title">Alfabetycznie</option>
      </select>

      <label class="check">
        <input type="checkbox" :checked="filters.onlyFree" @change="emit('change', { onlyFree: $event.target.checked })">
        Wolne miejsca
      </label>

      <label class="date-filter">
        📅
        <input type="date" :value="filters.date" @change="emit('change', { date: $event.target.value })">
      </label>
      <button v-if="filters.date" class="btn btn-light btn-small" @click="emit('change', { date: '' })">
        Każdy dzień
      </button>
    </div>
  </div>
</template>
