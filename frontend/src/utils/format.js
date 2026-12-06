// Stałe i funkcje pomocnicze do wyświetlania danych

export const SPORTS = [
  { name: 'Piłka nożna', icon: '⚽' },
  { name: 'Koszykówka', icon: '🏀' },
  { name: 'Siatkówka', icon: '🏐' },
  { name: 'Tenis', icon: '🎾' },
  { name: 'Piłka ręczna', icon: '🤾' }
]

export const LEVELS = ['Dowolny', 'Początkujący', 'Średniozaawansowany', 'Zaawansowany']

// Białystok i okolice - takie same granice jak w backendzie
export const AREA = { minLat: 52.95, maxLat: 53.3, minLng: 22.9, maxLng: 23.45 }
export const BIALYSTOK = [53.1325, 23.1688]

export function sportIcon(sportName) {
  const sport = SPORTS.find((s) => s.name === sportName)
  return sport ? sport.icon : '🏅'
}

// "Dzisiaj, 15:45", "Jutro, 18:00" albo "pt., 18.12.2026, 18:00"
export function formatDate(isoDate) {
  const date = new Date(isoDate)
  const time = date.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })
  const today = new Date()
  const tomorrow = new Date()
  tomorrow.setDate(today.getDate() + 1)

  if (date.toDateString() === today.toDateString()) return `Dzisiaj, ${time}`
  if (date.toDateString() === tomorrow.toDateString()) return `Jutro, ${time}`
  const day = date.toLocaleDateString('pl-PL', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
  return `${day}, ${time}`
}

// Data w formacie "2026-12-18" (czas lokalny)
export function dayKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

// Data ISO -> wartość dla <input type="datetime-local">
export function toInputDate(isoDate) {
  const d = new Date(isoDate)
  const hours = String(d.getHours()).padStart(2, '0')
  const minutes = String(d.getMinutes()).padStart(2, '0')
  return `${dayKey(d)}T${hours}:${minutes}`
}
