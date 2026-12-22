/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';

/** Versionsnummer aus package.json, gilt für Webseite und Android-App (README, „Version“) */
const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  build: {
    rollupOptions: {
      output: {
        // Große Bibliotheken als eigene Dateien, damit ein App-Update sie nicht neu laden muss
        manualChunks: {
          react: ['react', 'react-dom'],
          qr: ['jsqr', 'qrcode.react'],
          pocketbase: ['pocketbase'],
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
  },
  test: {
    // Die Oberflächen-Tests in e2e/ laufen mit Playwright (npm run e2e), nicht mit Vitest
    include: ['src/**/*.test.ts'],
  },
});
