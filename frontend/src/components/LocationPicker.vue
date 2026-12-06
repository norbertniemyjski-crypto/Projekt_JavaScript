<script setup>
import { onMounted, onUnmounted, useTemplateRef } from 'vue'
import L from 'leaflet'
import { BIALYSTOK } from '../utils/format.js'

// v-model z rodzica: obiekt { lat, lng } albo null
const point = defineModel({ type: Object, default: null })

const mapElement = useTemplateRef('mapElement')
let map = null
let marker = null

function showMarker(lat, lng) {
  const options = { radius: 9, color: '#ffffff', weight: 2, fillColor: '#e9573f', fillOpacity: 1 }
  if (marker) {
    marker.setLatLng([lat, lng])
  } else {
    marker = L.circleMarker([lat, lng], options).addTo(map)
  }
}

onMounted(() => {
  const start = point.value ? [point.value.lat, point.value.lng] : BIALYSTOK
  map = L.map(mapElement.value).setView(start, point.value ? 16 : 12)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map)

  if (point.value) showMarker(point.value.lat, point.value.lng)

  map.on('click', (e) => {
    const lat = Number(e.latlng.lat.toFixed(6))
    const lng = Number(e.latlng.lng.toFixed(6))
    point.value = { lat, lng }
    showMarker(lat, lng)
  })
})

onUnmounted(() => {
  if (map) map.remove()
})
</script>

<template>
  <div ref="mapElement" class="picker-map"></div>
</template>
