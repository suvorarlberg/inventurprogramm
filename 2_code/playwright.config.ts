import { defineConfig } from '@playwright/test';
import { PB_URL } from './e2e/seed';

/**
 * Oberflächen-Tests: echte App im Browser gegen ein echtes Test-PocketBase (server/test/start-pb.sh).
 * Start: `npm run e2e`. Den Server startet global-setup.ts, die App startet Playwright selbst.
 */
const APP_PORT = Number(process.env.E2E_APP_PORT ?? 5174);

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: `http://localhost:${APP_PORT}`,
    trace: 'off',
    locale: 'de-AT',
    ...(process.env.PW_CHROMIUM
      ? { launchOptions: { executablePath: process.env.PW_CHROMIUM } }
      : {}),
  },
  webServer: {
    command: `npx vite --port ${APP_PORT} --strictPort`,
    url: `http://localhost:${APP_PORT}`,
    reuseExistingServer: false,
    env: { VITE_POCKETBASE_URL: PB_URL },
  },
});
