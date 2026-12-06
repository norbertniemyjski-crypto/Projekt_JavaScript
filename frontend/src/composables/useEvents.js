// Komunikacja z API wydarzeń (/api/events)
import { ref } from 'vue'
import { apiFetch } from '../utils/api.js'

export function useEvents() {
  const events = ref([])
  const isLoading = ref(false)
  const error = ref(null)

  // GET /api/events z parametrami wyszukiwania, filtrowania i sortowania
  async function fetchEvents(filters = {}) {
    const params = new URLSearchParams()
    for (const key in filters) {
      if (filters[key] !== '' && filters[key] !== null && filters[key] !== undefined) {
        params.append(key, filters[key])
      }
    }

    isLoading.value = true
    error.value = null
    try {
      events.value = await apiFetch(`/api/events?${params}`)
    } catch (e) {
      error.value = e.message
    } finally {
      isLoading.value = false
    }
  }

  function fetchEvent(id) {
    return apiFetch(`/api/events/${id}`)
  }

  function createEvent(eventData) {
    return apiFetch('/api/events', { method: 'POST', body: eventData })
  }

  function updateEvent(id, eventData) {
    return apiFetch(`/api/events/${id}`, { method: 'PUT', body: eventData })
  }

  function deleteEvent(id) {
    return apiFetch(`/api/events/${id}`, { method: 'DELETE' })
  }

  function joinEvent(id) {
    return apiFetch(`/api/events/${id}/join`, { method: 'POST' })
  }

  function leaveEvent(id) {
    return apiFetch(`/api/events/${id}/leave`, { method: 'DELETE' })
  }

  return {
    events, isLoading, error,
    fetchEvents, fetchEvent, createEvent, updateEvent, deleteEvent, joinEvent, leaveEvent
  }
}
