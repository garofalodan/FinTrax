import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative paths so the app works at https://<user>.github.io/FinTrax/
  base: './',
  plugins: [react()],
})
