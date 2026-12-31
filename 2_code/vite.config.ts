/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';

/** Versionsnummer aus package.json, gilt für Webseite und Android-App (README, „Version“) */
const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};

/**
 * Schreibt version.json neben die Webseite. Daran erkennt eine schon offene Android-App, dass
 * inzwischen eine neue Version veröffentlicht wurde (src/utils/appUpdate.ts).
 */
const versionFile = (): Plugin => ({
  name: 'version-file',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) });
  },
});

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), versionFile()],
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
