import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  server: {
    // zapytania /api przekazujemy do backendu (Express na porcie 3000)
    proxy: {
      '/api': 'http://localhost:3000'
    }
  }
})
