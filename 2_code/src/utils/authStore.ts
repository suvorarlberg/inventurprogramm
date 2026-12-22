import { AuthRecord, BaseAuthStore } from 'pocketbase';

const STORAGE_KEY = 'pocketbase_auth';

/**
 * Speichert die Anmeldung. Mit „Angemeldet bleiben“ im localStorage (bleibt nach dem Schließen),
 * sonst im sessionStorage (gilt nur, bis der Tab oder Browser geschlossen wird). Der Schlüssel ist
 * derselbe wie bei PocketBase selbst, damit bestehende Anmeldungen gültig bleiben.
 */
export class KellerAuthStore extends BaseAuthStore {
  private remember: boolean;
  /** Ist der Speicher gesperrt, gilt die Anmeldung nur, solange die Seite offen ist */
  private memoryOnly = false;

  constructor() {
    super();
    this.remember = this.readFrom('sessionStorage') === null;
  }

  /** Vor dem Anmelden aufrufen */
  setRemember(remember: boolean): void {
    this.remember = remember;
  }

  // Immer aus dem Speicher lesen, damit mehrere offene Tabs denselben Stand haben
  override get token(): string {
    return this.memoryOnly ? this.baseToken : this.read()?.token || '';
  }

  override get record(): AuthRecord {
    return this.memoryOnly ? this.baseModel : this.read()?.record || null;
  }

  override get model(): AuthRecord {
    return this.record;
  }

  override save(token: string, record?: AuthRecord): void {
    try {
      const [target, other] = this.remember
        ? [window.localStorage, window.sessionStorage]
        : [window.sessionStorage, window.localStorage];
      target.setItem(STORAGE_KEY, JSON.stringify({ token, record: record ?? null }));
      other.removeItem(STORAGE_KEY);
      this.memoryOnly = false;
    } catch {
      this.memoryOnly = true;
    }
    super.save(token, record);
  }

  override clear(): void {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Speicher gesperrt: dort liegt dann auch nichts
    }
    super.clear();
  }

  private read(): { token: string; record: AuthRecord } | null {
    const raw = this.readFrom('sessionStorage') ?? this.readFrom('localStorage');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      // Ältere PocketBase-Versionen haben das Konto unter „model“ gespeichert
      return { token: parsed.token || '', record: parsed.record || parsed.model || null };
    } catch {
      return null;
    }
  }

  private readFrom(storage: 'localStorage' | 'sessionStorage'): string | null {
    try {
      return window[storage].getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }
}
