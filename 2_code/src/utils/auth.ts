import type { RecordModel } from 'pocketbase';
import { AppSettings, MemberAccount } from '../types';
import { buildMemberUsername, normalizeUsernameForComparison } from '../data/defaultData';
import type { KellerAuthStore } from './authStore';
import { isAppleApp, shareFile } from './apple';
import { getPocketBaseClient } from './pocketbaseSync';

/**
 * Konten wie in SiP: Anmeldung, Rollen und Passwörter liegen in der PocketBase-Collection `users`.
 * Die App speichert keine Passwörter. Die Regeln dazu stehen in server/pb_migrations und server/pb_hooks.
 */

export const PB_USERS_COLLECTION = 'users';
/** Mindestlänge, wenn ein Admin ein Passwort setzt (PocketBase verlangt 8) */
export const PB_MIN_PASSWORD_LENGTH = 8;
/** Muss zu MIN_LENGTH in server/pb_hooks/keller_accounts.pb.js passen */
export const OWN_PASSWORD_MIN_LENGTH = 10;

const INVALID_LOGIN = 'Benutzername oder Passwort ist falsch. Bitte versuch es noch einmal.';
const OFFLINE = 'Der Server ist gerade nicht erreichbar. Bitte versuche es später erneut.';

/** Kurzformen wie „admin“ oder „vorname.nachname“ in die E-Mail-Adresse des Kontos umwandeln */
export function toServerEmail(username: string): string {
  const raw = username.trim();
  const lower = raw.toLowerCase();
  if (lower === 'administrator') return 'admin@schuelerunion.at';
  if (lower.includes('@')) return lower;
  // Wer statt „vorname.nachname“ den vollen Namen eintippt, landet beim selben Konto
  if (/\s/.test(raw)) return buildMemberUsername(raw);
  return `${normalizeUsernameForComparison(raw)}@schuelerunion.at`;
}

/** Zufälliges Passwort, z. B. SU-aB3d-Ef5g-Hj7k. Ohne leicht verwechselbare Zeichen. */
export function generateRandomMemberPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const limit = 256 - (256 % chars.length); // gleichmäßige Verteilung
  let random = '';
  while (random.length < 12) {
    for (const byte of crypto.getRandomValues(new Uint8Array(24))) {
      if (byte < limit && random.length < 12) random += chars[byte % chars.length];
    }
  }
  return `SU-${random.match(/.{4}/g)!.join('-')}`;
}

export function errorStatus(err: unknown): number {
  const status = (err as { status?: unknown })?.status;
  return typeof status === 'number' ? status : 0;
}

/** Liest einen Grund aus der Fehlerantwort, oben oder in `data` (dort legen ihn die Server-Hooks ab). */
export function responseField(err: unknown, field: string): unknown {
  const response = (err as { response?: Record<string, unknown> })?.response;
  if (!response) return undefined;
  if (response[field] !== undefined) return response[field];
  const data = response.data as Record<string, unknown> | undefined;
  return data?.[field];
}

export function recordToAccount(record: RecordModel): MemberAccount {
  // Die Rolle kommt nur vom Server. Ohne gültige Rolle gibt es nur Mitgliedsrechte.
  return {
    id: record.id,
    name: (typeof record.name === 'string' && record.name.trim()) || record.email || 'Unbekannt',
    username: record.email || '',
    role: record.role === 'admin' ? 'admin' : 'mitglied',
    isDisabled: Boolean(record.isDisabled),
    mustChangePassword: Boolean(record.mustChangePassword),
    hasRealEmail: Boolean(record.realEmail),
    createdAt: record.created,
  };
}

export interface LoginResult {
  account?: MemberAccount;
  /** Das Konto hat 2FA: Es braucht zusätzlich den Code aus der Authenticator-App */
  needsCode?: boolean;
  /** Das Passwort stimmt, ist aber nur vorläufig und muss zuerst geändert werden */
  mustChangePassword?: boolean;
  errorReason?: string;
}

/** Header, in dem der Code aus der Authenticator-App mitgeht (wie in SiP) */
export const TWO_FACTOR_HEADER = 'X-SiP-2FA';

/**
 * Was der Server zum 2FA-Code sagt. Der Keller-Server meldet es über eigene
 * Schlüssel (kellerCodeRequired …), der SiP-Server über sip2fa.
 */
export function twoFactorReason(err: unknown): 'required' | 'invalid' | 'locked' | undefined {
  const sip = responseField(err, 'sip2fa');
  if (sip === 'required') return 'required';
  if (sip === 'invalid' || sip === 'used') return 'invalid';
  if (sip === 'locked') return 'locked';
  if (responseField(err, 'kellerCodeLocked') !== undefined) return 'locked';
  if (responseField(err, 'kellerCodeInvalid') !== undefined) return 'invalid';
  if (responseField(err, 'kellerCodeRequired') !== undefined) return 'required';
  return undefined;
}

export const TWO_FACTOR_INVALID =
  'Dieser Code stimmt nicht. Nimm den aktuellen Code aus der App. Jeder Code gilt nur einmal.';
export const TWO_FACTOR_LOCKED = 'Zu viele falsche Codes. Bitte versuche es in 15 Minuten erneut.';

/** Beispiel, wie der Benutzername aussieht */
export const LOGIN_EXAMPLE = 'max.mustermann@schuelerunion.at';
export const LOGIN_ADDRESS_ERROR = `Bitte gib deine ganze Adresse als Benutzernamen ein, z. B. ${LOGIN_EXAMPLE}.`;

/**
 * Beim Anmelden gilt nur die ganze Adresse, z. B. max.mustermann@schuelerunion.at. Groß- und
 * Kleinschreibung und Umlaute (ä statt ae) sind egal. Ohne ganze Adresse kommt null zurück.
 */
export function toLoginEmail(raw: string): string | null {
  const value = normalizeUsernameForComparison(raw);
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(value) ? value : null;
}

/** Einziger Anmeldeweg. Bei Erfolg liegt das Token im gespeicherten authStore des Clients. */
export async function signIn(
  settings: AppSettings,
  rawUser: string,
  password: string,
  code?: string,
  /** „Angemeldet bleiben“: auch nach dem Schließen des Browsers */
  remember = true,
): Promise<LoginResult> {
  const email = toLoginEmail(rawUser);
  if (!email) return { errorReason: LOGIN_ADDRESS_ERROR };
  const pb = getPocketBaseClient(settings);
  if (!pb) return { errorReason: OFFLINE };
  (pb.authStore as KellerAuthStore).setRemember(remember);
  try {
    const { record } = await pb.collection(PB_USERS_COLLECTION).authWithPassword(email, password, {
      requestKey: null,
      headers: code ? { [TWO_FACTOR_HEADER]: code.replace(/\s/g, '') } : {},
    });
    const account = recordToAccount(record);
    if (account.isDisabled) {
      pb.authStore.clear();
      return {
        errorReason: 'Dieses Konto ist gesperrt. Bitte wende dich an die Admins.',
      };
    }
    return { account };
  } catch (err) {
    pb.authStore.clear();
    if (responseField(err, 'kellerPassword') !== undefined) return { mustChangePassword: true };
    const codeReason = twoFactorReason(err);
    if (codeReason === 'required') return { needsCode: true };
    if (codeReason === 'invalid') return { needsCode: true, errorReason: TWO_FACTOR_INVALID };
    if (codeReason === 'locked') return { needsCode: true, errorReason: TWO_FACTOR_LOCKED };
    if (responseField(err, 'kellerDisabled') !== undefined) {
      return {
        errorReason: 'Dieses Konto ist gesperrt. Bitte wende dich an die Admins.',
      };
    }
    const status = errorStatus(err);
    if (status === 0 || status >= 500) return { errorReason: OFFLINE };
    if (status === 429) {
      return {
        errorReason: 'Zu viele Anmeldeversuche. Bitte warte kurz und versuche es erneut.',
      };
    }
    return { errorReason: INVALID_LOGIN };
  }
}

/**
 * Prüft die gespeicherte Anmeldung beim Server und holt Rolle und Sperre neu.
 * Ohne Empfang (im Keller) gilt der zuletzt bekannte Stand, damit man weiterarbeiten kann.
 * Gibt `null` zurück, wenn man sich neu anmelden muss.
 */
export async function refreshSession(settings: AppSettings): Promise<MemberAccount | null> {
  const pb = getPocketBaseClient(settings);
  const record = pb?.authStore.record;
  if (!pb || !record || record.collectionName !== PB_USERS_COLLECTION) {
    pb?.authStore.clear();
    return null;
  }
  try {
    const fresh = await pb.collection(PB_USERS_COLLECTION).authRefresh({ requestKey: null });
    const account = recordToAccount(fresh.record);
    if (account.isDisabled) {
      pb.authStore.clear();
      return null;
    }
    return account;
  } catch (err) {
    const status = errorStatus(err);
    if (status === 0 || status === 429 || status >= 500) return recordToAccount(record);
    pb.authStore.clear();
    return null;
  }
}

/** Zuletzt bekanntes Konto aus der gespeicherten Anmeldung, ohne den Server zu fragen */
export function getStoredAccount(settings: AppSettings): MemberAccount | null {
  const record = getPocketBaseClient(settings)?.authStore.record;
  return record && record.collectionName === PB_USERS_COLLECTION ? recordToAccount(record) : null;
}

export function signOut(settings: AppSettings): void {
  getPocketBaseClient(settings)?.authStore.clear();
}

/** Alle Konten. Nur Admins sehen laut List-Regel mehr als das eigene. */
export async function listAccounts(settings: AppSettings): Promise<MemberAccount[]> {
  const pb = getPocketBaseClient(settings);
  if (!pb) throw new Error(OFFLINE);
  const records = await pb.collection(PB_USERS_COLLECTION).getFullList({ requestKey: null });
  return sortAccountsByName(records.map(recordToAccount));
}

/** Alphabetisch nach Namen, deutsch sortiert (Ä bei A, Groß- und Kleinschreibung egal) */
export function sortAccountsByName(accounts: MemberAccount[]): MemberAccount[] {
  return [...accounts].sort((a, b) =>
    a.name.localeCompare(b.name, 'de', { sensitivity: 'base', numeric: true }),
  );
}

/** Neues Mitglied. Der Server markiert das Passwort als vorläufig. Gibt die ID zurück. */
export async function createAccount(
  settings: AppSettings,
  account: { name: string; username: string; hasRealEmail?: boolean },
  password: string,
): Promise<string> {
  const pb = getPocketBaseClient(settings);
  if (!pb) throw new Error(OFFLINE);
  const record = await pb.collection(PB_USERS_COLLECTION).create(
    {
      email: toServerEmail(account.username),
      emailVisibility: false,
      name: account.name.trim(),
      role: 'mitglied',
      isDisabled: false,
      password,
      passwordConfirm: password,
      ...(account.hasRealEmail ? { realEmail: true } : {}),
    },
    { requestKey: null },
  );
  return record.id;
}

export async function updateAccount(
  settings: AppSettings,
  id: string,
  changes: Partial<Pick<MemberAccount, 'name' | 'isDisabled'>>,
): Promise<void> {
  const pb = getPocketBaseClient(settings);
  if (!pb) throw new Error(OFFLINE);
  await pb.collection(PB_USERS_COLLECTION).update(id, changes, { requestKey: null });
}

/** Neues vorläufiges Passwort. Braucht die Manage-Regel, weil das alte nicht mitgeschickt wird. */
export async function setAccountPassword(
  settings: AppSettings,
  id: string,
  password: string,
): Promise<void> {
  const pb = getPocketBaseClient(settings);
  if (!pb) throw new Error(OFFLINE);
  await pb
    .collection(PB_USERS_COLLECTION)
    .update(id, { password, passwordConfirm: password }, { requestKey: null });
}

export async function deleteAccount(settings: AppSettings, id: string): Promise<void> {
  const pb = getPocketBaseClient(settings);
  if (!pb) throw new Error(OFFLINE);
  await pb.collection(PB_USERS_COLLECTION).delete(id, { requestKey: null });
}

/** Höchstlänge in Bytes, wie im Server-Hook (bcrypt prüft nicht mehr) */
export const OWN_PASSWORD_MAX_BYTES = 70;

export interface PasswordRule {
  label: string;
  met: boolean;
}

/** Anforderungen an ein eigenes Passwort, dieselben wie im Server-Hook */
export function checkNewPassword(
  newPassword: string,
  repeat: string,
  oldPassword?: string,
): PasswordRule[] {
  const rules: PasswordRule[] = [
    {
      label: `Mindestens ${OWN_PASSWORD_MIN_LENGTH} Zeichen`,
      met: newPassword.length >= OWN_PASSWORD_MIN_LENGTH,
    },
    {
      label: 'Nicht zu lang (höchstens etwa 70 Zeichen)',
      met: new TextEncoder().encode(newPassword).length <= OWN_PASSWORD_MAX_BYTES,
    },
    {
      label: 'Kein Leerzeichen am Anfang oder Ende',
      met: newPassword === newPassword.trim(),
    },
    {
      label: 'Beide Eingaben sind gleich',
      met: newPassword !== '' && newPassword === repeat,
    },
  ];
  if (oldPassword) {
    rules.push({
      label: 'Anders als das bisherige Passwort',
      met: newPassword !== oldPassword,
    });
  }
  return rules;
}

/** Ersetzt das eigene Passwort. Gibt eine Fehlermeldung zurück oder null, wenn es geklappt hat. */
export async function changeOwnPassword(
  settings: AppSettings,
  rawUser: string,
  oldPassword: string,
  newPassword: string,
): Promise<string | null> {
  const email = toLoginEmail(rawUser);
  if (!email) return LOGIN_ADDRESS_ERROR;
  const pb = getPocketBaseClient(settings);
  if (!pb) return OFFLINE;
  try {
    await pb.send('/api/keller/password', {
      method: 'POST',
      body: { identity: email, oldPassword, newPassword },
      requestKey: null,
    });
    return null;
  } catch (err) {
    switch (responseField(err, 'kellerPassword')) {
      case 'too_short':
        return `Das neue Passwort muss mindestens ${OWN_PASSWORD_MIN_LENGTH} Zeichen haben.`;
      case 'too_long':
        return 'Das neue Passwort ist zu lang. Bitte wähle ein kürzeres.';
      case 'same':
        return 'Bitte wähle ein anderes Passwort als das bisherige.';
      case 'spaces':
        return 'Das Passwort darf nicht mit einem Leerzeichen anfangen oder aufhören.';
      case 'admin':
        return 'Admin-Passwörter ändert der Superuser im PocketBase-Dashboard.';
      case 'invalid':
        return 'Das bisherige Passwort stimmt nicht.';
      default: {
        const status = errorStatus(err);
        if (status === 0) return OFFLINE;
        // Unbekannter Fehler: Code und Text mitgeben, damit man ihn melden kann
        const message = (err as { response?: { message?: string } })?.response?.message;
        return `Das Passwort konnte nicht geändert werden (Fehler ${status}${
          message ? `: ${message}` : ''
        }). Bitte melde das den Admins.`;
      }
    }
  }
}

/** Fehlertext für Admin-Aktionen an Konten */
export function describeAccountError(err: unknown): string {
  const status = errorStatus(err);
  if (status === 0) return 'Server nicht erreichbar.';
  if (status === 403 || status === 404) {
    return 'Der Server hat die Änderung nicht erlaubt. Sind die Server-Dateien eingespielt?';
  }
  const data = (err as { response?: { data?: Record<string, { message?: string }> } })?.response
    ?.data;
  if (data?.email) return 'Diesen Benutzernamen gibt es schon.';
  const details = Object.entries(data ?? {})
    .map(([field, value]) => `${field}: ${value?.message ?? 'ungültig'}`)
    .join(', ');
  return details || (err as Error)?.message || 'Unbekannter Fehler.';
}

/** Zugangsdaten als Text, zum Weitergeben an genau diese Person */
export function buildCredentialsText(
  account: Pick<MemberAccount, 'name' | 'username'>,
  password?: string,
): string {
  return [
    `Inventurprogramm – Zugangsdaten für: ${account.name}`,
    `Benutzername: ${account.username}`,
    `Passwort: ${password ?? '(nicht einsehbar, bei Bedarf ein neues setzen)'}`,
    'Adresse: https://keller.schuelerunion-vorarlberg.at/',
    ...(password ? ['Bei der ersten Anmeldung legst du ein eigenes Passwort fest.'] : []),
    '',
  ].join('\n');
}

export function downloadText(filename: string, content: string) {
  if (isAppleApp()) {
    shareFile(filename, content);
    return;
  }
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Namen aus der bisherigen Namensliste, für die es in PocketBase noch kein Konto gibt */
export function findNamesWithoutAccount(
  names: string[],
  existing: MemberAccount[],
): { name: string; username: string }[] {
  const taken = new Set(existing.map((a) => a.username.toLowerCase()));
  // Auch über den Namen abgleichen: Admin-Konten haben einen anderen Benutzernamen als ihr Name ergäbe
  const takenNames = new Set(existing.map((a) => a.name.trim().toLocaleLowerCase('de')));
  const result: { name: string; username: string }[] = [];
  for (const raw of names) {
    const name = raw?.trim();
    if (!name || takenNames.has(name.toLocaleLowerCase('de'))) continue;
    const username = toServerEmail(buildMemberUsername(name));
    if (taken.has(username) || username.startsWith('admin@')) continue;
    taken.add(username);
    result.push({ name, username });
  }
  return result;
}
