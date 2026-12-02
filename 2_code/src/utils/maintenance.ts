import { useEffect, useState } from 'react';
import PocketBase, { BaseAuthStore, ClientResponseError } from 'pocketbase';
import { normalizePocketBaseUrl, POCKETBASE_DEFAULT_URL } from './pocketbaseSync';

/**
 * Wartungsmodus wie in SiP. Liegt auf dem Server (Collection `keller_maintenance`), damit Admins ihn
 * ohne neue App-Version schalten können.
 */
export interface MaintenanceState {
  active: boolean;
  message: string;
}

export const MAINTENANCE_COLLECTION = 'keller_maintenance';
export const MAINTENANCE_RECORD_ID = 'kellerwartung00';
const CACHE_KEY = 'keller_maintenance_v1';
const BYPASS_KEY = 'keller_maintenance_bypass_v1';
const SETTINGS_KEY = 'vk_app_settings_v1';
const POLL_MS = 60_000;

/**
 * Anders als in SiP startet die App ohne Wartung, solange der Server noch nichts gesagt hat. So sperrt
 * eine neue App-Version niemanden aus, bevor die Server-Dateien installiert sind, und das Handy im Keller
 * ohne Empfang bleibt benutzbar.
 */
const FALLBACK: MaintenanceState = { active: false, message: '' };

/** Server-Adresse aus den gespeicherten Einstellungen, sonst die Standard-Adresse */
export function getMaintenanceServerUrl(): string {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    const url = normalizePocketBaseUrl(saved?.pocketbaseUrl);
    if (url) return url;
  } catch {
    // Gespeicherte Daten sind unlesbar: Standard verwenden.
  }
  return POCKETBASE_DEFAULT_URL;
}

/** Liest einen Datensatz vom Server in den Stand der App. Unbekannte Werte gelten als „aus“. */
export function parseMaintenanceRecord(record: unknown): MaintenanceState {
  const data = (record ?? {}) as { active?: unknown; message?: unknown };
  return { active: data.active === true, message: String(data.message ?? '') };
}

function readCache(): MaintenanceState {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (saved && typeof saved.active === 'boolean') {
      return { active: saved.active, message: String(saved.message ?? '') };
    }
  } catch {
    // Gespeicherte Daten sind unlesbar: ohne sie weiterarbeiten.
  }
  return FALLBACK;
}

let current: MaintenanceState = readCache();
const listeners = new Set<(state: MaintenanceState) => void>();

function publish(next: MaintenanceState) {
  if (next.active === current.active && next.message === current.message) return;
  current = next;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    // Browser-Speicher gesperrt oder voll: ohne ihn weiterarbeiten.
  }
  // Endet die Wartung, gilt die Umgehung beim nächsten Mal nicht mehr.
  if (!next.active) clearMaintenanceBypass();
  listeners.forEach((listener) => listener(next));
}

/** Liest den Stand vom Server. Ohne Anmeldung, weil die Wartungsseite davor erscheint. */
export async function loadMaintenance(): Promise<MaintenanceState> {
  const url = `${getMaintenanceServerUrl()}/api/collections/${MAINTENANCE_COLLECTION}/records/${MAINTENANCE_RECORD_ID}`;
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (response.ok) {
      publish(parseMaintenanceRecord(await response.json()));
    } else if (response.status === 404) {
      // Collection oder Eintrag fehlt auf dem Server: Es gibt keine Wartung.
      publish(FALLBACK);
    }
  } catch (err) {
    console.warn('Wartungsmodus konnte nicht geladen werden:', err);
  }
  return current;
}

/** Aktueller Stand. Fragt den Server beim Start, jede Minute und wenn das Fenster wieder aktiv wird. */
export function useMaintenance(): MaintenanceState {
  const [state, setState] = useState(current);
  useEffect(() => {
    listeners.add(setState);
    setState(current);
    void loadMaintenance();
    const timer = setInterval(() => void loadMaintenance(), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadMaintenance();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      listeners.delete(setState);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return state;
}

/** Ein Admin hat die Wartung auf diesem Gerät umgangen. Gilt, bis die Wartung endet. */
export function hasMaintenanceBypass(): boolean {
  try {
    return localStorage.getItem(BYPASS_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setMaintenanceBypass() {
  try {
    localStorage.setItem(BYPASS_KEY, 'true');
  } catch {
    // Browser-Speicher gesperrt: gilt dann nur bis zum Neuladen.
  }
}

export function clearMaintenanceBypass() {
  try {
    localStorage.removeItem(BYPASS_KEY);
  } catch {
    // Browser-Speicher gesperrt: nichts zu tun.
  }
}

/** Kurzformen wie „admin“ oder „vorname.nachname“ in die E-Mail-Adresse des Kontos umwandeln */
export function toServerEmail(username: string): string {
  const raw = username.trim();
  const lower = raw.toLowerCase();
  if (lower === 'administrator') return 'admin@schuelerunion.at';
  return lower.includes('@') ? lower : `${lower}@schuelerunion.at`;
}

function responseField(err: unknown, field: string): unknown {
  if (err instanceof ClientResponseError) return (err.response as Record<string, unknown>)?.[field];
  return undefined;
}

function errorStatus(err: unknown): number {
  return err instanceof ClientResponseError ? err.status : 0;
}

export interface AdminLoginResult {
  /** Angemeldeter Client mit Admin-Rolle. Hält die Anmeldung nur im Speicher, nie im Browser. */
  client?: PocketBase;
  /** Passwort stimmt, der Server verlangt noch einen App- oder Notfallcode */
  needsCode?: boolean;
  errorReason?: string;
}

/**
 * Meldet ein Konto aus `users` beim Server an und prüft die Rolle „admin“. Die Anmeldung bleibt in einem
 * eigenen Client, damit die Anmeldung der Mitglieder in der App unberührt bleibt.
 */
export async function loginServerAdmin(
  username: string,
  password: string,
  code?: string,
): Promise<AdminLoginResult> {
  const client = new PocketBase(getMaintenanceServerUrl(), new BaseAuthStore());
  client.autoCancellation(false);
  try {
    const { record } = await client.collection('users').authWithPassword(toServerEmail(username), password, {
      requestKey: null,
      headers: code ? { 'X-SiP-2FA': code.trim() } : {},
    });
    if (record.role !== 'admin' || record.isDisabled) {
      client.authStore.clear();
      return { errorReason: 'Dafür brauchst du ein Admin-Konto.' };
    }
    return { client };
  } catch (err) {
    client.authStore.clear();
    const reason = responseField(err, 'sip2fa');
    if (reason === 'required') return { needsCode: true };
    if (reason === 'invalid' || reason === 'used') {
      return { needsCode: true, errorReason: 'Dieser Code stimmt nicht.' };
    }
    if (reason === 'locked') {
      return { errorReason: 'Zu viele falsche Eingaben. Bitte versuche es in 15 Minuten erneut.' };
    }
    const status = errorStatus(err);
    if (status === 0 || status >= 500) {
      return { errorReason: 'Der Server ist gerade nicht erreichbar. Bitte versuche es später erneut.' };
    }
    if (status === 429) {
      return { errorReason: 'Zu viele Anmeldeversuche. Bitte warte kurz und versuche es erneut.' };
    }
    return { errorReason: 'Benutzername oder Passwort ist falsch. Bitte versuch es noch einmal.' };
  }
}

export type MaintenanceError = 'password' | 'forbidden' | 'missing' | 'network';

/** Schaltet den Wartungsmodus oder ändert den Text. Der Server prüft Rolle und Passwort. */
export async function saveMaintenance(
  client: PocketBase,
  password: string,
  changes: Partial<MaintenanceState>,
): Promise<{ ok: true; state: MaintenanceState } | { ok: false; error: MaintenanceError }> {
  try {
    const result = await client.send('/api/keller/maintenance', {
      method: 'POST',
      body: { password, ...changes },
      requestKey: null,
    });
    const state = parseMaintenanceRecord(result);
    publish(state);
    return { ok: true, state };
  } catch (err) {
    if (responseField(err, 'kellerMaintenance') === 'password') return { ok: false, error: 'password' };
    const status = errorStatus(err);
    if (status === 401 || status === 403) return { ok: false, error: 'forbidden' };
    if (status === 404) return { ok: false, error: 'missing' };
    return { ok: false, error: 'network' };
  }
}
