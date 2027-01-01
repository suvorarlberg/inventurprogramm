import { readFileSync } from 'node:fs';
import { expect, Page, test } from '@playwright/test';
import { ADMIN } from './seed';

/** Dateien speichern: im Browser als Download, in der Android-App über den Speichern-Dialog */

interface SavedFile {
  filename: string;
  content: string;
  mimeType: string;
}
type AppWindow = Window & { savedFiles: SavedFile[]; answer: 'saved' | 'cancelled' | 'failed' };

async function openExport(page: Page) {
  await page.goto('/');
  await page.getByLabel('Benutzername').fill(ADMIN.email);
  await page.getByLabel('Passwort', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('img', { name: 'synchronisiert', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Admin', exact: true }).click();
  await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
  await page.getByRole('button', { name: 'Export & Backup', exact: true }).click();
}

/** Stellt die Android-Seite nach. Ohne Plugin ist es eine App vor 2.7.2. */
async function mockAndroidApp(page: Page, withPlugin: boolean) {
  await page.addInitScript((hasPlugin) => {
    const app = window as unknown as AppWindow;
    app.savedFiles = [];
    app.answer = 'saved';
    Object.assign(window, {
      androidBridge: { postMessage: () => {} },
      Capacitor: {
        PluginHeaders: hasPlugin
          ? [{ name: 'FileSave', methods: [{ name: 'saveText', rtype: 'promise' }] }]
          : [],
        nativePromise: (_plugin: string, _method: string, options: SavedFile) => {
          app.savedFiles.push(options);
          return app.answer === 'failed'
            ? Promise.reject(new Error('voll'))
            : Promise.resolve({ saved: app.answer === 'saved' });
        },
      },
    });
  }, withPlugin);
}

const savedFiles = (page: Page) => page.evaluate(() => (window as unknown as AppWindow).savedFiles);
const setAnswer = (page: Page, answer: AppWindow['answer']) =>
  page.evaluate((a) => void ((window as unknown as AppWindow).answer = a), answer);

test('Browser: alle CSV-Dateien kommen als Download an', async ({ page }) => {
  await openExport(page);
  for (const [button, filename, text] of [
    [/Mustervorlage/, /_Vorlage\.csv$/, 'Pilsener Bier'],
    [/Bestandsliste/, /_Bestand_.*\.csv$/, 'Kabeltrommel'],
    [/Logbuch \/ Historie/, /_Logbuch_.*\.csv$/, 'Buchungsart'],
  ] as const) {
    const waiting = page.waitForEvent('download');
    await page.getByRole('button', { name: button }).click();
    const download = await waiting;
    expect(download.suggestedFilename()).toMatch(filename);
    expect(readFileSync(await download.path(), 'utf8')).toContain(text);
  }
});

test('Android-App: speichert über den Dialog und meldet Abbruch und Fehler', async ({ page }) => {
  await mockAndroidApp(page, true);
  await openExport(page);
  const inventory = page.getByRole('button', { name: /Bestandsliste/ });

  await inventory.click();
  await expect(page.getByText('Die Datei ist gespeichert.')).toBeVisible();
  const [file] = await savedFiles(page);
  expect(file.filename).toMatch(/_Bestand_.*\.csv$/);
  expect(file.mimeType).toBe('text/csv');
  expect(file.content).toContain('Kabeltrommel');

  await setAnswer(page, 'cancelled');
  await inventory.click();
  await expect(page.getByText('Die Datei wurde nicht gespeichert.')).toBeVisible();

  await setAnswer(page, 'failed');
  await inventory.click();
  await expect(page.getByText('konnte nicht gespeichert werden')).toBeVisible();
});

test('Android-App: Logbuch lässt sich erst nach gespeicherter Sicherung abschließen', async ({
  page,
}) => {
  await mockAndroidApp(page, true);
  await openExport(page);
  const backup = page.getByRole('button', { name: '1. Sicherung herunterladen' });
  const finish = page.getByRole('button', { name: '2. Logbuch abschließen' });

  await setAnswer(page, 'cancelled');
  await backup.click();
  await expect(page.getByText('Die Datei wurde nicht gespeichert.')).toBeVisible();
  await expect(finish).toBeDisabled();

  await setAnswer(page, 'saved');
  await backup.click();
  await expect(finish).toBeEnabled();
  const names = (await savedFiles(page)).map((f) => f.filename.split('.').pop());
  expect(names).toEqual(['csv', 'csv', 'json']);
});

test('Ältere Android-App: sagt, dass sie aktualisiert werden muss', async ({ page }) => {
  await mockAndroidApp(page, false);
  await openExport(page);
  await page.getByRole('button', { name: /Bestandsliste/ }).click();
  await expect(page.getByText('kann noch keine Dateien speichern')).toBeVisible();
});
