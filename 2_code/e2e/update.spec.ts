import { expect, test } from '@playwright/test';
import { MEMBER } from './seed';

// Sonst beantwortet der Service Worker die Anfragen, und page.route sieht sie nicht
test.use({ serviceWorkers: 'block' });

/** Update-Hinweis der Android-App. Die Android-Seite ist nachgestellt, installiert ist 99.0.0. */
test('Die offene Android-App findet eine neue Version, ohne neu gestartet zu werden', async ({
  page,
}) => {
  let published = '99.0.0';
  let requests = 0;
  await page.route('**/version.json', (route) => {
    requests++;
    return route.fulfill({ json: { version: published } });
  });
  await page.addInitScript(() => {
    Object.assign(window, {
      androidBridge: { postMessage: () => {} },
      Capacitor: {
        PluginHeaders: [{ name: 'AppUpdate', methods: [{ name: 'getInfo', rtype: 'promise' }] }],
        nativePromise: () => Promise.resolve({ versionName: '99.0.0' }),
      },
    });
  });
  await page.clock.install();
  await page.goto('/');
  await page.getByLabel('Benutzername').fill(MEMBER.email);
  await page.getByLabel('Passwort', { exact: true }).fill(MEMBER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('navigation', { name: 'Bereiche' })).toBeVisible();
  await expect.poll(() => requests).toBeGreaterThan(0);
  const notice = page.getByRole('region', { name: 'App-Update' });
  await expect(notice).toHaveCount(0);

  // Regelmäßig, solange die App offen ist
  published = '99.0.1';
  await page.clock.fastForward('31:00');
  await expect(notice).toContainText('Neue Version 99.0.1 verfügbar');

  // „Später“ gilt für diese Version, auch bei der nächsten Suche
  await notice.getByRole('button', { name: 'Später' }).click();
  const before = requests;
  await page.clock.fastForward('31:00');
  await expect.poll(() => requests).toBeGreaterThan(before);
  await expect(notice).toHaveCount(0);

  // Beim Zurückkehren in die App
  published = '99.0.2';
  await page.clock.fastForward('06:00');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(notice).toContainText('Neue Version 99.0.2 verfügbar');
});
