import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // dev: /api goes to the backend (apps/backend, port 4000)
  server: {
    proxy: {
      '/api': 'http://localhost:4000'
    }
  },
  test: {
    environment: 'jsdom',
    globals: true,
    css: false,
    // ResizeObserver / matchMedia mocks for recharts and framer-motion
    setupFiles: ['./src/test/setup.js']
  }
});
