import reactPlugin from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [reactPlugin()],
  build: {
    license: { fileName: 'THIRD-PARTY-LICENSES.md' },
    target: 'chrome120'
  }
})
