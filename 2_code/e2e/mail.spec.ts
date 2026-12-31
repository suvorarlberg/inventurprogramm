import { expect, Page, test } from '@playwright/test';
import { startMailbox } from '../../server/test/mailbox.mjs';
import { ADMIN, PB_URL } from './seed';

/** Einladung und „Passwort vergessen“ im Browser, mit echten E-Mails an ein Test-Postfach. */

test.skip(process.env.PB_MODE === 'legacy', 'Das alte PocketBase sendet keine E-Mails');

let box: Awaited<ReturnType<typeof startMailbox>>;

async function setSmtp(smtp: object) {
  const res = await fetch(`${PB_URL}/api/settings`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: process.env.E2E_SUPER_TOKEN ?? '',
    },
    body: JSON.stringify({ smtp }),
  });
  if (!res.ok) throw new Error(await res.text());
}

test.beforeAll(async () => {
  box = await startMailbox();
  await setSmtp({ enabled: true, host: '127.0.0.1', port: box.port, tls: false });
});

test.afterAll(async () => {
  await setSmtp({ enabled: false });
  box.close();
});

async function fillLogin(page: Page, email: string, password: string) {
  await page.getByLabel('Benutzername').fill(email);
  await page.getByLabel('Passwort', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
}

const linkIn = (mail: { text: string }) => /#passwort=[\w.-]+/.exec(mail.text)![0];

async function shot(page: Page, name: string) {
  if (process.env.E2E_SHOTS) {
    await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png` });
  }
}

async function choosePassword(page: Page, password: string) {
  await expect(page.getByRole('heading', { name: 'Passwort festlegen' })).toBeVisible();
  await page.getByLabel('Neues Passwort', { exact: false }).first().fill(password);
  await page.getByLabel('Neues Passwort wiederholen').fill(password);
  await shot(page, 'link');
  await page.getByRole('button', { name: 'Passwort speichern' }).click();
}

test('Admin lädt ein, Mitglied legt sein Passwort fest und setzt es später zurück', async ({
  page,
  browser,
}) => {
  await page.goto('/');
  await fillLogin(page, ADMIN.email, ADMIN.password);
  await page.getByRole('button', { name: 'Admin', exact: true }).click();
  await page.getByRole('button', { name: 'Mitglieder', exact: true }).click();
  await page.getByRole('button', { name: 'Konto anlegen', exact: true }).click();
  const create = page.getByRole('dialog', { name: 'Konto anlegen' });
  const name = create.getByLabel('Vor- und Nachname');
  await create.getByLabel('E-Mail-Adresse').fill('mia.muster@schuelerunion.at');
  await expect(name).toHaveValue('Mia Muster');
  // Von Hand geändert bleibt der Name, auch wenn sich die Adresse danach noch ändert
  await name.fill('Mia Sophie Muster');
  await create.getByLabel('E-Mail-Adresse').fill('mia.muster');
  await expect(name).toHaveValue('Mia Sophie Muster');
  await shot(page, 'anlegen');
  await create.getByRole('button', { name: 'Anlegen und einladen' }).click();
  await expect(page.getByText(/Einladung an mia.muster@schuelerunion.at gesendet/)).toBeVisible();
  await expect(page.getByText('Mia Sophie Muster', { exact: true })).toBeVisible();

  const invitation = await box.next();
  expect(invitation.to).toEqual(['mia.muster@schuelerunion.at']);
  const member = await (await browser.newContext({ baseURL: 'http://localhost:5174' })).newPage();
  await member.goto(`/${linkIn(invitation)}`);
  await choosePassword(member, 'mias-erstes-passwort');
  await expect(member.getByText('Dein Passwort ist gespeichert')).toBeVisible();
  await expect(member.getByLabel('Benutzername')).toHaveValue('mia.muster@schuelerunion.at');
  await member.getByLabel('Passwort', { exact: true }).fill('mias-erstes-passwort');
  await member.getByRole('button', { name: 'Anmelden' }).click();
  await expect(member.getByRole('navigation', { name: 'Bereiche' })).toBeVisible();

  // Passwort vergessen. Der Link geht auch auf, während noch jemand angemeldet ist.
  const other = await (await browser.newContext({ baseURL: 'http://localhost:5174' })).newPage();
  await other.goto('/');
  await other.getByRole('button', { name: 'Passwort vergessen?' }).click();
  await other.getByLabel('E-Mail-Adresse').fill('mia.muster@schuelerunion.at');
  await shot(other, 'vergessen');
  await other.getByRole('button', { name: 'Link senden' }).click();
  await expect(other.getByText(/bekommst du gleich eine E-Mail/)).toBeVisible();
  const reset = linkIn(await box.next());
  await member.goto(`/${reset}`);
  await choosePassword(member, 'mias-zweites-passwort');
  await fillLogin(member, 'mia.muster@schuelerunion.at', 'mias-zweites-passwort');
  await expect(member.getByRole('navigation', { name: 'Bereiche' })).toBeVisible();

  // Derselbe Link gilt kein zweites Mal
  await other.goto(`/${reset}`);
  await choosePassword(other, 'mias-drittes-passwort');
  await expect(other.getByText('Dieser Link gilt nicht mehr')).toBeVisible();
});

test('Admin bestätigt die Adresse eines bestehenden Mitglieds', async ({ page, browser }) => {
  await page.goto('/');
  await fillLogin(page, ADMIN.email, ADMIN.password);
  await page.getByRole('button', { name: 'Admin', exact: true }).click();
  await page.getByRole('button', { name: 'Mitglieder', exact: true }).click();
  await page.getByRole('button', { name: 'Adressen bestätigen' }).click();
  const dialog = page.getByRole('dialog');
  const input = dialog.getByRole('textbox', { name: /Alt/ });
  await input.fill('privat@gmail.com');
  await dialog.getByRole('button', { name: /^(Für 1 bestätigen|Speichern)$/ }).click();
  await expect(dialog.getByRole('alert')).toContainText('Vereinsadresse');
  await input.fill('alt.mitglied@schuelerunion.at');
  await shot(page, 'adressen');
  await dialog.getByRole('button', { name: /^(Für 1 bestätigen|Speichern)$/ }).click();
  await expect(dialog.getByText('Gespeichert', { exact: true })).toBeVisible();
  // Dabei geht keine E-Mail hinaus, „Passwort vergessen“ geht aber ab jetzt
  const other = await (await browser.newContext({ baseURL: 'http://localhost:5174' })).newPage();
  await other.goto('/');
  await other.getByRole('button', { name: 'Passwort vergessen?' }).click();
  await other.getByLabel('E-Mail-Adresse').fill('alt.mitglied@schuelerunion.at');
  await other.getByRole('button', { name: 'Link senden' }).click();
  const mail = await box.next();
  expect(mail.to).toEqual(['alt.mitglied@schuelerunion.at']);
  expect(mail.text).toContain('Zurücksetzen des Passworts');
});
