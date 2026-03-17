import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3333,
    strictPort: true, // Serwer się nie uruchomi, jeśli port 3333 będzie zajęty
    host: true,
  }
})