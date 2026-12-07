import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import { useAuth } from './composables/useAuth.js'

import 'leaflet/dist/leaflet.css'
import './assets/main.css'

// Najpierw sprawdzamy zapisany token, żeby router wiedział, czy użytkownik jest zalogowany
const { loadUser } = useAuth()

loadUser().then(() => {
  createApp(App).use(router).mount('#app')
})
