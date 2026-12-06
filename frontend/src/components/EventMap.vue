<script setup>
import { onMounted, onUnmounted, watch, useTemplateRef } from 'vue'
import L from 'leaflet'
import { BIALYSTOK, sportIcon, formatDate } from '../utils/format.js'

const props = defineProps({
  events: { type: Array, default: () => [] },
  selectedId: { type: Number, default: null },
  zoom: { type: Number, default: 13 }
})
const emit = defineEmits(['select'])

const mapElement = useTemplateRef('mapElement')
let map = null
let markers = []

// Treść dymka budujemy jako tekst, a nie HTML (dane pochodzą od użytkowników)
function popupContent(event) {
  const div = document.createElement('div')
  const title = document.createElement('strong')
  title.textContent = `${sportIcon(event.sport_type)} ${event.title}`
  const info = document.createElement('div')
  info.textContent = `${formatDate(event.date_time)} · wolne: ${event.free_slots}/${event.max_players}`
  div.append(title, info)
  return div
}

function drawMarkers() {
  markers.forEach((m) => m.remove())
  markers = props.events.map((event) => {
    const selected = event.id === props.selectedId
    const marker = L.circleMarker([event.latitude, event.longitude], {
      radius: selected ? 11 : 8,
      color: '#ffffff',
      weight: 2,
      fillColor: selected ? '#e9573f' : '#0b0c5a',
      fillOpacity: 1
    })
      .addTo(map)
      .bindPopup(popupContent(event))
    marker.on('click', () => emit('select', event.id))
    marker.eventId = event.id
    return marker
  })

  // gdy mamy jedno wydarzenie (np. widok szczegółów), centrujemy na nim mapę
  if (props.events.length === 1) {
    map.setView([props.events[0].latitude, props.events[0].longitude], props.zoom)
  }
}

onMounted(() => {
  map = L.map(mapElement.value).setView(BIALYSTOK, props.zoom)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map)
  drawMarkers()
})

onUnmounted(() => {
  if (map) map.remove()
})

watch(() => props.events, drawMarkers)

// zaznaczenie karty na liście -> przesuwamy mapę do punktu
watch(() => props.selectedId, (id) => {
  drawMarkers()
  const marker = markers.find((m) => m.eventId === id)
  if (marker) {
    map.setView(marker.getLatLng(), Math.max(map.getZoom(), 15))
    marker.openPopup()
  }
})
</script>

<template>
  <div ref="mapElement" class="map"></div>
</template>
