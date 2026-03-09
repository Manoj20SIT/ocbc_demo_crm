import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 8082,
    proxy: {
      '/profiles': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/cases': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
