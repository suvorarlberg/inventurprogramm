/**
 * Einladung und „Passwort vergessen“ per E-Mail. Den Versand macht der Server
 * (server/pb_hooks/keller_mail.pb.js). Kann er keine E-Mails senden, zeigt die App nichts davon an.
 */
import { AppSettings, MemberAccount } from '../types';
import { errorStatus, PB_USERS_COLLECTION, responseField } from './auth';
import { getPocketBaseClient } from './pocketbaseSync';

/** Nur Vereinsadressen, keine privaten */
export const CLUB_MAIL_DOMAINS = ['schuelerunion.at', 'schuelerunion-vorarlberg.at'];

const OFFLINE = 'Der Server ist gerade nicht erreichbar. Bitte versuche es später erneut.';

/** Fehlertext zu einer eingegebenen Adresse, sonst null */
export function clubMailProblem(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(value)) {
    return 'Bitte gib eine vollständige E-Mail-Adresse ohne Umlaute ein.';
  }
  if (!CLUB_MAIL_DOMAINS.includes(value.split('@')[1])) {
    return `Bitte nimm die Vereinsadresse, sie endet auf @${CLUB_MAIL_DOMAINS[0]}.`;
  }
  return null;
}

/** Ob der Server E-Mails senden kann. Bei älteren Servern oder ohne Empfang: nein. */
export async function isMailEnabled(settings: AppSettings): Promise<boolean> {
  try {
    const res = await getPocketBaseClient(settings)?.send('/api/keller/mail', { requestKey: null });
    return res?.enabled === true;
  } catch {
    return false;
  }
}

/** Trägt die echte Adresse ein. Ändert sie sich, muss sich die Person neu anmelden. */
export async function setAccountEmail(
  settings: AppSettings,
  id: string,
  email: string,
): Promise<void> {
  const pb = getPocketBaseClient(settings);
  if (!pb) throw new Error(OFFLINE);
  await pb
    .collection(PB_USERS_COLLECTION)
    .update(id, { email: email.trim().toLowerCase(), realEmail: true }, { requestKey: null });
}

const INVITE_CHUNK = 20; // Muss zur Grenze in server/pb_hooks/keller_mail.pb.js passen

const INVITE_REASONS: Record<string, string> = {
  no_address: 'keine bestätigte E-Mail-Adresse',
  disabled: 'Konto ist gesperrt',
  admin: 'Admins bekommen keine Links',
  has_password: 'hat schon ein eigenes Passwort',
  missing: 'Konto nicht gefunden',
  failed: 'der Mailserver hat die E-Mail nicht angenommen',
};

/** Sendet die Einladung an Mitglieder ohne eigenes Passwort. Gibt Fehler je Konto-ID zurück. */
export async function sendInvites(
  settings: AppSettings,
  ids: string[],
): Promise<Map<string, string>> {
  const pb = getPocketBaseClient(settings);
  if (!pb) throw new Error(OFFLINE);
  const failed = new Map<string, string>();
  for (let i = 0; i < ids.length; i += INVITE_CHUNK) {
    const chunk = ids.slice(i, i + INVITE_CHUNK);
    try {
      const res = await pb.send('/api/keller/invite', {
        method: 'POST',
        body: { ids: chunk },
        requestKey: null,
      });
      for (const r of res.results as { id: string; sent: boolean; reason?: string }[]) {
        if (!r.sent) failed.set(r.id, INVITE_REASONS[r.reason ?? ''] ?? 'nicht gesendet');
      }
    } catch (err) {
      const reason =
        errorStatus(err) === 429 ? 'zu viele auf einmal, bitte kurz warten' : 'nicht gesendet';
      for (const id of chunk) failed.set(id, reason);
    }
  }
  return failed;
}

/** Fordert einen Link an. Der Server verrät nicht, ob es das Konto gibt. */
export async function requestPasswordLink(
  settings: AppSettings,
  email: string,
): Promise<string | null> {
  const pb = getPocketBaseClient(settings);
  if (!pb) return OFFLINE;
  try {
    await pb.collection(PB_USERS_COLLECTION).requestPasswordReset(email, { requestKey: null });
    return null;
  } catch (err) {
    const status = errorStatus(err);
    if (status === 429) return 'Zu viele Versuche. Bitte warte 5 Minuten.';
    if (status === 0 || status >= 500) return OFFLINE;
    return 'Das hat nicht geklappt. Bitte prüfe die Adresse.';
  }
}

export interface PasswordLink {
  token: string;
  /** Adresse des Kontos, für den Passwort-Manager und die Anmeldung danach */
  email: string;
}

/** Liest den Link aus einer E-Mail (…/#passwort=…). Geprüft wird er erst vom Server. */
export function parsePasswordLink(hash: string): PasswordLink | null {
  const token = /^#passwort=([\w-]+\.[\w-]+\.[\w-]+)$/.exec(hash)?.[1];
  if (!token) return null;
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const email = (JSON.parse(atob(base64)) as { email?: unknown }).email;
    return { token, email: typeof email === 'string' ? email : '' };
  } catch {
    return { token, email: '' };
  }
}

export const LINK_EXPIRED =
  'Dieser Link gilt nicht mehr. Fordere bei der Anmeldung über „Passwort vergessen?“ einen neuen an.';

/** Setzt das Passwort über den Link. Gibt eine Fehlermeldung zurück oder null, wenn es geklappt hat. */
export async function confirmPasswordLink(
  settings: AppSettings,
  token: string,
  password: string,
): Promise<string | null> {
  const pb = getPocketBaseClient(settings);
  if (!pb) return OFFLINE;
  try {
    await pb
      .collection(PB_USERS_COLLECTION)
      .confirmPasswordReset(token, password, password, { requestKey: null });
    return null;
  } catch (err) {
    const status = errorStatus(err);
    if (status === 0 || status >= 500) return OFFLINE;
    if (status === 429) return 'Zu viele Versuche. Bitte warte 5 Minuten.';
    if (responseField(err, 'token') !== undefined) return LINK_EXPIRED;
    if (status === 403) return 'Dieses Konto ist gesperrt. Bitte wende dich an die Admins.';
    return 'Der Server hat das Passwort nicht angenommen. Bitte wähle ein anderes.';
  }
}

/** Mitglieder, deren Adresse noch kein Admin bestätigt hat */
export function membersWithoutMail(accounts: MemberAccount[]): MemberAccount[] {
  return accounts.filter((a) => a.role === 'mitglied' && !a.isDisabled && !a.hasRealEmail);
}
