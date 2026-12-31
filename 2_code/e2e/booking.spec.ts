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

/** Das kleine Symbol neben dem Namen in der Kopfzeile */
function syncState(page: Page, name: string) {
  return page.getByRole('img', { name, exact: true });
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
  await expect(syncState(page, 'synchronisiert')).toBeVisible();

  // Entnehmen: 2 Cola und 1 Kabeltrommel
  await itemCard(page, 'Cola').getByTitle('+1').click();
  await itemCard(page, 'Cola').getByTitle('+1').click();
  await itemCard(page, 'Kabeltrommel').getByTitle('+1').click();
  await page.getByPlaceholder('Dein Name').fill('Anna Beispiel');
  await page.getByRole('button', { name: 'Entnahme jetzt buchen (2)' }).click();

  await expect(itemCard(page, 'Cola').getByText('18 Stück')).toBeVisible();
  await expect(syncState(page, 'synchronisiert')).toBeVisible({ timeout: 20_000 });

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
  await expect(syncState(page, 'synchronisiert')).toBeVisible();
  const before = (await serverRecords('keller_transactions', superToken())).length;

  await context.setOffline(true);
  await itemCard(page, 'Cola').getByTitle('+1').click();
  await page.getByPlaceholder('Dein Name').fill('Anna Beispiel');
  await page.getByRole('button', { name: 'Entnahme jetzt buchen (1)' }).click();
  await expect(syncState(page, 'offline, 1 ausstehend')).toBeVisible();
  expect((await serverRecords('keller_transactions', superToken())).length).toBe(before);

  await context.setOffline(false);
  await expect(syncState(page, 'synchronisiert')).toBeVisible({ timeout: 20_000 });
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

test('Kellerliste reserviert: die zweite Liste lässt sich nicht ausbuchen und nennt den Grund', async ({
  page,
}) => {
  page.on('dialog', (dialog) => void dialog.accept());
  await login(page, MEMBER.email, MEMBER.password);
  await expect(syncState(page, 'synchronisiert')).toBeVisible();
  await page.getByRole('button', { name: /^Kellerliste/ }).click();

  for (const name of ['Sommerfest', 'Klausur']) {
    await page.getByPlaceholder(/^Neues Projekt/).fill(name);
    await page.getByRole('button', { name: 'Projekt anlegen' }).click();
    await expect(page.getByRole('heading', { name: `Projekt: ${name}` })).toBeVisible();
    await page.getByPlaceholder(/^Artikel suchen/).fill('Sandwichtoaster');
    await expect(page.getByPlaceholder('0', { exact: true })).toHaveCount(1);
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
  await expect(syncState(page, 'synchronisiert')).toBeVisible();
  await page.getByRole('button', { name: /^Kellerliste/ }).click();
  await page.getByPlaceholder(/^Neues Projekt/).fill('Vereinsabend');
  await page.getByRole('button', { name: 'Projekt anlegen' }).click();
  await expect(page.getByRole('heading', { name: 'Projekt: Vereinsabend' })).toBeVisible();
  await page.getByPlaceholder(/^Artikel suchen/).fill('Beamer');
  await expect(page.getByPlaceholder('0', { exact: true })).toHaveCount(1);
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

test('„Angemeldet bleiben“ entscheidet, ob die Anmeldung das Schließen des Browsers übersteht', async ({
  page,
  context,
}) => {
  const nav = (p: Page) => p.getByRole('navigation', { name: 'Bereiche' });
  await page.goto('/');
  await page.getByLabel('Angemeldet bleiben').uncheck();
  await page.getByLabel('Benutzername').fill(MEMBER.email);
  await page.getByLabel('Passwort', { exact: true }).fill(MEMBER.password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(syncState(page, 'synchronisiert')).toBeVisible();
  // Neu laden geht, ein neuer Tab (wie nach dem Schließen) braucht eine neue Anmeldung
  await page.reload();
  await expect(nav(page)).toBeVisible();
  await page.close();
  const second = await context.newPage();
  await second.goto('/');
  await expect(second.getByRole('button', { name: 'Anmelden' })).toBeVisible();

  // Mit Haken (Voreinstellung) bleibt die Anmeldung
  await login(second, MEMBER.email, MEMBER.password);
  await expect(syncState(second, 'synchronisiert')).toBeVisible();
  await second.close();
  const third = await context.newPage();
  await third.goto('/');
  await expect(nav(third)).toBeVisible();
});

test('In einem niedrigen Fenster bleibt der Buchen-Knopf erreichbar', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 480 });
  await login(page, MEMBER.email, MEMBER.password);
  await expect(syncState(page, 'synchronisiert')).toBeVisible();
  await itemCard(page, 'Cola').getByTitle('+1').click();
  const book = page.getByRole('button', { name: 'Entnahme jetzt buchen (1)' });
  await expect(book).toBeInViewport({ ratio: 1 });
  // Auch bei offener Namensliste: Der Klick (ohne vorheriges Scrollen) trifft den Knopf
  await page.getByPlaceholder('Dein Name').click();
  await expect(book).toBeInViewport({ ratio: 1 });
  const box = (await book.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(300);
  await page.mouse.up();
  await expect(page.getByText(/erfolgreich gebucht/)).toBeVisible();
});

test('Texterkennung: Mengenfeld bleibt neben der rechten Spalte sichtbar', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await login(page, MEMBER.email, MEMBER.password);
  await expect(syncState(page, 'synchronisiert')).toBeVisible();
  await page.getByRole('button', { name: 'Textblock einfügen' }).click();
  await page.getByPlaceholder(/^Beispiel: Fürs Sommerfest/).fill('2 Cola');
  const amount = (await page.getByLabel('Menge', { exact: true }).boundingBox())!;
  const aside = (await page
    .getByRole('complementary', { name: 'Buchung abschließen' })
    .boundingBox())!;
  expect(amount.x + amount.width).toBeLessThan(aside.x);
});

test('Eine ausgebuchte Kellerliste lässt sich nicht direkt noch einmal ausbuchen', async ({
  page,
}) => {
  page.on('dialog', (dialog) => void dialog.accept());
  await login(page, MEMBER.email, MEMBER.password);
  await expect(syncState(page, 'synchronisiert')).toBeVisible();
  await page.getByRole('button', { name: /^Kellerliste/ }).click();
  await page.getByPlaceholder(/^Neues Projekt/).fill('Grillabend');
  await page.getByRole('button', { name: 'Projekt anlegen' }).click();
  await page.getByPlaceholder(/^Artikel suchen/).fill('Cola');
  await expect(page.getByPlaceholder('0', { exact: true })).toHaveCount(1);
  await page.getByPlaceholder('0', { exact: true }).fill('1');
  const bookOut = page.getByRole('button', { name: /Ausbuchen/ });
  await bookOut.click();
  await expect(page.getByText(/wurde erfolgreich als Entnahme/)).toBeVisible();
  await expect(bookOut).toHaveCount(0);
  await page.getByRole('button', { name: 'Wieder planen' }).click();
  await expect(bookOut).toBeVisible();
});

test('Admin benennt eine Kategorie um, Mitglieder sehen den neuen Namen', async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await expect(syncState(page, 'synchronisiert')).toBeVisible();
  await page.getByRole('button', { name: 'Admin', exact: true }).click();
  await page.getByRole('button', { name: 'Kategorien', exact: true }).click();
  await page.getByRole('button', { name: 'Kategorie „Verbrauchsmaterial“ bearbeiten' }).click();
  const dialog = page.getByRole('dialog', { name: 'Kategorie bearbeiten' });

  // Ein vergebener Name wird abgelehnt
  await dialog.getByLabel('Name', { exact: true }).fill('Lebensmittel');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog.getByRole('alert')).toContainText('gibt es schon');

  await dialog.getByLabel('Name', { exact: true }).fill('Putzmittel');
  await dialog.getByLabel('Kurzname').fill('Putzen');
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/4.png` });
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Putzmittel', { exact: true })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/5.png` });
  await expect
    .poll(async () =>
      JSON.stringify(await serverRecords('keller_items', superToken())).includes('Putzmittel'),
    )
    .toBe(true);

  await page.getByRole('button', { name: 'Abmelden' }).click();
  await page.evaluate(() => localStorage.clear());
  await login(page, MEMBER.email, MEMBER.password);
  await expect(page.getByRole('button', { name: /^Putzen/ })).toBeVisible();
});

/** Karte in der Klick-Liste mit genau diesem Namen */
function bookingCard(page: Page, name: string) {
  return page
    .locator('div.grid > div', { has: page.getByRole('heading', { name, exact: true }) })
    .last();
}

/** Wie beim Zurückkehren in die App: Abgleich sofort statt nach 15 Sekunden */
async function syncNow(page: Page) {
  const pulled = page.waitForResponse(
    (r) => r.url().includes('/keller_transactions/records') && r.request().method() === 'GET',
  );
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await pulled;
  await page.waitForTimeout(500);
}

async function enterExpiry(page: Page, name: string, date: string) {
  await bookingCard(page, name)
    .getByTitle(/Ablaufdatum/)
    .click();
  const dialog = page.getByRole('dialog', { name: 'Ablaufdatum / MHD' });
  await dialog.getByLabel('Mindestens haltbar bis').fill(date);
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toHaveCount(0);
}

const serverExpiry = async (name: string) =>
  (
    (await serverRecords('keller_items', superToken())).find((i) => i.name === name)?.payload as {
      expiryDate?: string;
    }
  )?.expiryDate;

test('MHD ohne Empfang eingetragen kommt später am Server an', async ({ page, context }) => {
  await login(page, MEMBER.email, MEMBER.password);
  await expect(syncState(page, 'synchronisiert')).toBeVisible();
  await context.setOffline(true);
  await enterExpiry(page, 'Kabeltrommel', '2031-06-06');
  await expect(syncState(page, 'offline, 1 ausstehend')).toBeVisible();
  await context.setOffline(false);
  await expect(syncState(page, 'synchronisiert')).toBeVisible({ timeout: 20_000 });
  await expect(bookingCard(page, 'Kabeltrommel').getByText('MHD: 06.06.2031')).toBeVisible();
  expect(await serverExpiry('Kabeltrommel')).toBe('2031-06-06');
});

test('MHD bleibt sichtbar, wenn während des Hochladens abgeglichen wird', async ({ page }) => {
  await login(page, MEMBER.email, MEMBER.password);
  await expect(syncState(page, 'synchronisiert')).toBeVisible();
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/keller_items/records/**', async (route) => {
    if (route.request().method() === 'PATCH') await held;
    await route.continue();
  });
  await enterExpiry(page, 'Cola', '2031-07-07');
  // Ein Abgleich lädt zuerst hoch und wartet, deshalb hier nur kurz anstoßen
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(1500);
  await expect(bookingCard(page, 'Cola').getByText('MHD: 07.07.2031')).toBeVisible();
  release();
  await expect.poll(() => serverExpiry('Cola')).toBe('2031-07-07');
  await syncNow(page);
  await expect(bookingCard(page, 'Cola').getByText('MHD: 07.07.2031')).toBeVisible();
});

test('MHD lässt sich im Formular und beim Klonen ohne Unterbrechung eintippen', async ({
  page,
}) => {
  await login(page, ADMIN.email, ADMIN.password);
  await expect(syncState(page, 'synchronisiert')).toBeVisible();
  await page.getByRole('button', { name: 'Inventur', exact: true }).click();
  await page
    .getByRole('button', { name: /Neuer Artikel|^Neu/ })
    .first()
    .click();
  const form = page.getByRole('dialog', { name: 'Neuer Artikel' });
  await form.getByRole('button', { name: /Technik/ }).click();
  await form.getByText('Weitere Angaben').click();
  const expiry = form.getByLabel(/^MHD/);
  await expiry.click({ position: { x: 15, y: 20 } });
  await page.keyboard.type('03032031');
  await expect(expiry).toHaveValue('2031-03-03');
  await expect(expiry).toBeFocused();
  await form.getByRole('button', { name: 'Abbrechen' }).click();

  await page.getByRole('button', { name: 'Admin', exact: true }).click();
  await page.locator('main [title*="lon"]').first().click();
  const name = page.locator('form input[type=text]').first();
  const cloneExpiry = page.locator('form input[type=date]').first();
  await name.fill('Mein Klon');
  await cloneExpiry.fill('2031-05-05');
  await syncNow(page);
  await expect(name).toHaveValue('Mein Klon');
  await expect(cloneExpiry).toHaveValue('2031-05-05');
});

test('Am kleinen Handy ist der erste Artikel ohne Scrollen zu sehen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await login(page, MEMBER.email, MEMBER.password);
  await expect(syncState(page, 'synchronisiert')).toBeVisible();
  const first = page.locator('div.grid > div', { has: page.getByRole('heading') }).first();
  await expect(first).toBeInViewport({ ratio: 1 });
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/6.png` });
});

test('Suche: Feld zeigt den Text sofort, die Liste zieht nach', async ({ page }) => {
  await login(page, MEMBER.email, MEMBER.password);
  await expect(syncState(page, 'synchronisiert')).toBeVisible();
  const search = page.getByLabel('Artikel oder Stellplatz suchen');

  await search.pressSequentially('kabel');
  await expect(search).toHaveValue('kabel');
  await expect(page.getByRole('heading', { name: 'Kabeltrommel' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Beamer' })).toHaveCount(0);

  // Karten arbeiten nach dem Suchen mit dem aktuellen Stand der Auswahl
  await itemCard(page, 'Kabeltrommel').getByTitle('+1').click();
  await itemCard(page, 'Kabeltrommel').getByTitle('+1').click();
  await page.getByRole('button', { name: '✕' }).click();
  await expect(search).toHaveValue('');
  await expect(page.getByRole('heading', { name: 'Beamer' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Entnahme jetzt buchen (1)' })).toBeVisible();
});

test('Suche in Inventur und Admin-Bereich: Liste zieht nach, neuer Artikel übernimmt den Text', async ({
  page,
}) => {
  await login(page, ADMIN.email, ADMIN.password);
  await expect(syncState(page, 'synchronisiert')).toBeVisible();

  await page.getByRole('button', { name: 'Inventur', exact: true }).click();
  const search = page.getByLabel('Artikel suchen', { exact: true });
  await search.pressSequentially('beam');
  await expect(page.getByLabel('Gezählt: Beamer')).toBeVisible();
  await expect(page.getByLabel('Gezählt: Kabeltrommel')).toHaveCount(0);
  await page.getByRole('button', { name: 'Suche leeren' }).click();
  await expect(search).toHaveValue('');
  await expect(page.getByLabel('Gezählt: Kabeltrommel')).toBeVisible();

  // Gleich nach dem letzten Buchstaben anlegen: Der ganze Text steht im Formular
  await search.pressSequentially('Leinwand');
  await page.getByRole('button', { name: 'Neuer Artikel' }).click();
  await expect(page.locator('#item-name')).toHaveValue('Leinwand');
  await page.keyboard.press('Escape');

  await page
    .getByRole('button', { name: /^Admin/ })
    .first()
    .click();
  await page.getByPlaceholder('Suchen nach Name, Stellplatz').pressSequentially('kabel');
  await expect(page.getByText('Kabeltrommel', { exact: true })).toBeVisible();
  await expect(page.getByText('Beamer', { exact: true })).toHaveCount(0);
});
