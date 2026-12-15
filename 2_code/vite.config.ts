/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: true,
  },
  test: {
    // Die Oberflächen-Tests in e2e/ laufen mit Playwright (npm run e2e), nicht mit Vitest
    include: ['src/**/*.test.ts'],
  },
});
