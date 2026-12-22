import { expect, Page, test } from '@playwright/test';
import { ADMIN, MEMBER, serverRecords } from './seed';

/**
 * Die wichtigsten Abläufe im Browser: anmelden, entnehmen, zurückgeben. Geprüft wird auch, dass die
 * Buchungen wirklich auf dem Server ankommen.
 */

async function login(page: Page, email: string, password: string) {
  await page.goto('/');
  await page.getByLabel('Benutzername').fill(email);
  await page.getByLabel('Passwort', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
}

function itemCard(page: Page, name: string) {
  return page
    .locator('div.rounded-lg', { has: page.getByText(name, { exact: true }) })
    .filter({
      has: page.getByTitle('+1'),
    })
    .last();
}

const superToken = () => process.env.E2E_SUPER_TOKEN ?? '';

/** Buchungen, die Anna in diesem Test angelegt hat (ohne die Altdaten vom Server vor dem Update) */
async function annasTransactions() {
  const txs = await serverRecords('keller_transactions', superToken());
  return txs.filter((t) => (t.payload as { personName?: string })?.personName === 'Anna Beispiel');
}

test('falsches Passwort zeigt einen Hinweis', async ({ page }) => {
  await login(page, MEMBER.email, 'falsch-falsch');
  await expect(page.getByText('Benutzername oder Passwort ist falsch')).toBeVisible();
});

test('Mitglied meldet sich an, entnimmt und gibt ein Leihgerät zurück', async ({ page }) => {
  await login(page, MEMBER.email, MEMBER.password);
  await expect(page.getByText('Anna Beispiel · synchronisiert')).toBeVisible();

  // Entnehmen: 2 Cola und 1 Kabeltrommel
  await itemCard(page, 'Cola').getByTitle('+1').click();
  await itemCard(page, 'Cola').getByTitle('+1').click();
  await itemCard(page, 'Kabeltrommel').getByTitle('+1').click();
  await page.getByPlaceholder('Dein Name').fill('Anna Beispiel');
  await page.getByRole('button', { name: 'Entnahme jetzt buchen (2)' }).click();

  await expect(itemCard(page, 'Cola').getByText('18 Stück')).toBeVisible();
  await expect(page.getByText('Anna Beispiel · synchronisiert')).toBeVisible({ timeout: 20_000 });

  // Auf dem Server angekommen: Buchung mit Konto und neuer Bestand
  await expect
    .poll(async () => {
      const txs = await annasTransactions();
      return txs.filter((t) => (t.payload as { type?: string })?.type === 'withdraw').length;
    })
    .toBe(1);
  const items = await serverRecords('keller_items', superToken());
  expect(items.find((i) => i.name === 'Cola')?.quantity).toBe(18);
  expect(items.find((i) => i.name === 'Kabeltrommel')?.quantity).toBe(2);

  // Zurückgeben: die Kabeltrommel kommt zurück
  await page.getByRole('button', { name: 'Zurückgeben' }).first().click();
  await page.getByRole('button', { name: /^Entnahme Anna Beispiel/ }).click();
  // Das Leihgerät ist schon als zurück eingetragen, die Cola gilt als verbraucht
  await page.getByRole('button', { name: 'Rückgabe für dieses Event abschließen' }).click();
  await expect(itemCard(page, 'Kabeltrommel').getByText('3 Stück')).toBeVisible();

  await expect
    .poll(async () => {
      const items = await serverRecords('keller_items', superToken());
      return items.find((i) => i.name === 'Kabeltrommel')?.quantity;
    })
    .toBe(3);
  const txs = await annasTransactions();
  expect(txs.map((t) => (t.payload as { type?: string }).type).sort()).toEqual([
    'return',
    'withdraw',
  ]);
  // Jede Buchung weiß, welches Konto sie angelegt hat
  expect(new Set(txs.map((t) => t.created_by)).size).toBe(1);
  expect(txs[0].created_by).toBeTruthy();
});

test('ohne Empfang wird gebucht und später abgeglichen', async ({ page, context }) => {
  await login(page, MEMBER.email, MEMBER.password);
  await expect(page.getByText('Anna Beispiel · synchronisiert')).toBeVisible();
  const before = (await serverRecords('keller_transactions', superToken())).length;

  await context.setOffline(true);
  await itemCard(page, 'Cola').getByTitle('+1').click();
  await page.getByPlaceholder('Dein Name').fill('Anna Beispiel');
  await page.getByRole('button', { name: 'Entnahme jetzt buchen (1)' }).click();
  await expect(page.getByText('offline, 1 ausstehend')).toBeVisible();
  expect((await serverRecords('keller_transactions', superToken())).length).toBe(before);

  await context.setOffline(false);
  await expect(page.getByText('Anna Beispiel · synchronisiert')).toBeVisible({ timeout: 20_000 });
  await expect
    .poll(async () => (await serverRecords('keller_transactions', superToken())).length)
    .toBe(before + 1);
});

test('Admins sehen den Admin-Bereich, Mitglieder nicht', async ({ page }) => {
  await login(page, MEMBER.email, MEMBER.password);
  await expect(page.getByRole('navigation', { name: 'Bereiche' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Admin' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Abmelden' }).click();

  await login(page, ADMIN.email, ADMIN.password);
  await expect(page.getByRole('button', { name: 'Admin', exact: true })).toBeVisible();
});

test('Hell bleibt nach dem Neuladen hell, der Browser darf es nicht abdunkeln', async ({
  page,
}) => {
  const colorScheme = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).colorScheme.split(' ').sort());

  await login(page, MEMBER.email, MEMBER.password);
  expect(await colorScheme()).toEqual(['dark']);
  await page.getByRole('button', { name: 'Hell anzeigen' }).click();
  await page.reload();

  await expect(page.getByRole('button', { name: 'Dunkel anzeigen' })).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(245, 244, 240)');
  // Ohne "only" färbt der Adaptive Dunkelmodus von Safari die helle Ansicht um
  expect(await colorScheme()).toEqual(['light', 'only']);
});

test('Kellerliste reserviert: die zweite Liste lässt sich nicht ausbuchen und nennt den Grund', async ({
  page,
}) => {
  page.on('dialog', (dialog) => void dialog.accept());
  await login(page, MEMBER.email, MEMBER.password);
  await expect(page.getByText('Anna Beispiel · synchronisiert')).toBeVisible();
  await page.getByRole('button', { name: /^Kellerliste/ }).click();

  for (const name of ['Sommerfest', 'Klausur']) {
    await page.getByPlaceholder(/^Neues Projekt/).fill(name);
    await page.getByRole('button', { name: 'Projekt anlegen' }).click();
    await expect(page.getByRole('heading', { name: `Projekt: ${name}` })).toBeVisible();
    await page.getByPlaceholder(/^Artikel suchen/).fill('Sandwichtoaster');
    await page.getByPlaceholder('0', { exact: true }).fill('1');
    await expect(page.getByText('1 Stück Sandwichtoaster')).toBeVisible();
  }

  // Zweite Liste: für die erste reserviert
  const bookOut = page.getByRole('button', { name: /Ausbuchen/ });
  const dialog = page.getByRole('dialog', { name: 'Ausbuchen nicht möglich' });
  await bookOut.click();
  await expect(dialog).toContainText('1 Stück reserviert für „Sommerfest“ (Anna Beispiel)');
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/1.png` });
  await dialog.getByRole('button', { name: 'Verstanden' }).click();

  // Die erste Liste darf ausbuchen
  await page.getByText('Sommerfest', { exact: true }).click();
  await bookOut.click();
  await expect(page.getByText(/wurde erfolgreich als Entnahme/)).toBeVisible();

  // Danach ist der Artikel für die zweite schon ausgebucht
  await page.getByText('Klausur', { exact: true }).click();
  await bookOut.click();
  await expect(dialog).toContainText('1 Stück schon ausgebucht für „Sommerfest“ (Anna Beispiel)');
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/2.png` });
  // Hochgeladen wird im Hintergrund
  await expect
    .poll(async () => {
      const items = await serverRecords('keller_items', superToken());
      return items.find((i) => i.name === 'Sandwichtoaster')?.quantity;
    })
    .toBe(0);
});

test('Reserviertes lässt sich einzeln nur für das Event der Kellerliste entnehmen', async ({
  page,
}) => {
  await login(page, MEMBER.email, MEMBER.password);
  await expect(page.getByText('Anna Beispiel · synchronisiert')).toBeVisible();
  await page.getByRole('button', { name: /^Kellerliste/ }).click();
  await page.getByPlaceholder(/^Neues Projekt/).fill('Vereinsabend');
  await page.getByRole('button', { name: 'Projekt anlegen' }).click();
  await expect(page.getByRole('heading', { name: 'Projekt: Vereinsabend' })).toBeVisible();
  await page.getByPlaceholder(/^Artikel suchen/).fill('Beamer');
  await page.getByPlaceholder('0', { exact: true }).fill('1');
  await expect(page.getByText('1 Stück Beamer')).toBeVisible();

  await page.getByRole('button', { name: 'Buchen', exact: true }).click();
  await itemCard(page, 'Beamer').getByTitle('+1').click();
  await page.getByPlaceholder('Dein Name').fill('Anna Beispiel');
  await page.getByLabel('Zweck / Event').fill('Klausur');
  await page.getByRole('button', { name: 'Entnahme jetzt buchen (1)' }).click();
  await expect(page.getByText(/^Nicht gebucht/)).toBeVisible();
  await expect(
    page.getByText('1 Stück reserviert für „Vereinsabend“ (Anna Beispiel)'),
  ).toBeVisible();
  await expect(itemCard(page, 'Beamer').getByText('1 Stück')).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/3.png` });

  // Mit dem richtigen Event geht es, und auf der Kellerliste ist es erledigt
  await page.getByRole('button', { name: 'Für „Vereinsabend“ entnehmen' }).click();
  await page.getByRole('button', { name: 'Entnahme jetzt buchen (1)' }).click();
  await expect(itemCard(page, 'Beamer').getByText('0 Stück')).toBeVisible();
  await page.getByRole('button', { name: /^Kellerliste/ }).click();
  await page.getByText('Vereinsabend', { exact: true }).click();
  await expect(page.getByText('Ausgebucht', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('1 Stück Beamer')).toHaveCount(0);
});
