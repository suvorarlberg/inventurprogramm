import {
  Capacitor,
  PluginListenerHandle,
  registerPlugin,
  SystemBars,
  SystemBarsStyle,
} from '@capacitor/core';
import type { Reminder, WidgetOverview } from '../logic/appleOverview';

/**
 * Funktionen der Apple-App (iPhone, iPad, Mac). Gegenstück in Swift: ios/App/App/KellerApplePlugin.swift.
 * Webseite und Android-App laufen denselben Code, dort bleibt alles wie im Browser.
 */
interface KellerApplePlugin {
  scanQr(): Promise<{ code?: string }>;
  shareFile(options: { filename: string; content: string }): Promise<void>;
  printPage(options: { title: string }): Promise<void>;
  haptic(options: { type: 'success' | 'error' }): Promise<void>;
  getLock(): Promise<AppLockState>;
  setLock(options: { enabled: boolean }): Promise<AppLockState>;
  getReminders(): Promise<{ enabled: boolean }>;
  setReminders(options: { enabled: boolean }): Promise<{ enabled: boolean }>;
  updateOverview(options: { overview?: string; reminders: Reminder[] }): Promise<void>;
  addListener(
    event: 'open',
    listener: (data: { target: string }) => void,
  ): Promise<PluginListenerHandle>;
  mirrorSave(options: { key: string; value: string }): Promise<void>;
  mirrorLoad(): Promise<{ values: Record<string, string> }>;
  mirrorClear(): Promise<void>;
}

export interface AppLockState {
  enabled: boolean;
  /** „Face ID“, „Touch ID“ oder „Gerätecode“, je nach Gerät */
  method: string;
}

const KellerApple = registerPlugin<KellerApplePlugin>('KellerApple');

export function isAppleApp(): boolean {
  return Capacitor.getPlatform() === 'ios';
}

/** Öffnet den Scanner von Apple. `null` heißt abgebrochen. */
export async function scanQrNative(): Promise<string | null> {
  return (await KellerApple.scanQr()).code ?? null;
}

/** Fehlercodes aus QrScannerViewController.swift als Text für das Scanner-Fenster */
export function describeScanError(err: unknown): string {
  switch ((err as { code?: unknown })?.code) {
    case 'DENIED':
      return 'Die Kamera ist für diese App gesperrt. Erlaube sie in den iOS-Einstellungen unter „Inventurprogramm“ oder wähle den Stellplatz von Hand.';
    case 'NO_CAMERA':
      return 'Dieses Gerät hat keine Kamera. Wähle den Stellplatz von Hand.';
    default:
      return 'Die Kamera konnte nicht gestartet werden. Bitte noch einmal versuchen oder den Stellplatz von Hand wählen.';
  }
}

/** Übergibt eine Textdatei an „Teilen“, von dort geht sie z. B. in Dateien, Mail oder Excel */
export function shareFile(filename: string, content: string): void {
  KellerApple.shareFile({ filename, content }).catch((err: unknown) => {
    console.error('Teilen fehlgeschlagen', err);
  });
}

/** Druckt die aktuelle Seite. Der Druckbefehl des Browsers tut in der Apple-App nichts. */
export function printPage(): void {
  if (!isAppleApp()) {
    window.print();
    return;
  }
  KellerApple.printPage({ title: document.title }).catch((err: unknown) => {
    console.error('Drucken fehlgeschlagen', err);
  });
}

/** Kurze Vibration, wenn eine Buchung gespeichert ist */
export function hapticSuccess(): void {
  if (isAppleApp()) void KellerApple.haptic({ type: 'success' }).catch(() => {});
}

export const getAppLock = () => KellerApple.getLock();
export const setAppLock = (enabled: boolean) => KellerApple.setLock({ enabled });

export const getReminders = async () => (await KellerApple.getReminders()).enabled;
export const setReminders = async (enabled: boolean) =>
  (await KellerApple.setReminders({ enabled })).enabled;

/** Widget und Erinnerungen auf den neuen Stand bringen. `null` nach dem Abmelden leert beides. */
export function updateAppleOverview(
  data: { overview: WidgetOverview; reminders: Reminder[] } | null,
): void {
  if (!isAppleApp()) return;
  void KellerApple.updateOverview(
    data
      ? { overview: JSON.stringify(data.overview), reminders: data.reminders }
      : { reminders: [] },
  ).catch(() => {});
}

/** Womit die App geöffnet wurde: langer Druck aufs App-Symbol oder Tippen aufs Widget */
export type OpenTarget = 'scan' | 'shopping' | 'loans';

export function onAppleOpen(listener: (target: OpenTarget) => void): () => void {
  if (!isAppleApp()) return () => {};
  const handle = KellerApple.addListener('open', ({ target }) => listener(target as OpenTarget));
  return () => void handle.then((h) => h.remove());
}

/** Statusleiste passend zu hell oder dunkel */
export function setAppleBarStyle(theme: 'dark' | 'light'): void {
  if (!isAppleApp()) return;
  const style = theme === 'light' ? SystemBarsStyle.Light : SystemBarsStyle.Dark;
  void SystemBars.setStyle({ style }).catch(() => {});
}

/**
 * Zweitkopie außerhalb der Webansicht: iOS darf deren Speicher leeren, wenn der Platz knapp wird.
 * Die Anmeldung gehört bewusst nicht dazu, dann meldet man sich einfach neu an.
 */
export function mirrorToDevice(key: string, value: string): void {
  if (isAppleApp()) void KellerApple.mirrorSave({ key, value }).catch(() => {});
}

export async function clearDeviceMirror(): Promise<void> {
  if (isAppleApp()) await KellerApple.mirrorClear().catch(() => {});
}

/** Holt die Zweitkopie zurück, aber nur, wenn der Speicher der Webansicht wirklich leer ist */
export function restoreMissing(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  values: Record<string, string>,
): boolean {
  const keys = Object.keys(values);
  if (keys.length === 0 || keys.some((key) => storage.getItem(key) !== null)) return false;
  for (const key of keys) storage.setItem(key, values[key]);
  return true;
}

/** Vor dem ersten Zeichnen: Platz für Kamera-Aussparung schaffen und verlorene Daten zurückholen */
export async function prepareAppleApp(): Promise<void> {
  document.documentElement.classList.add('apple-app');
  document
    .querySelector('meta[name="viewport"]')
    ?.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover',
    );
  try {
    const { values } = await KellerApple.mirrorLoad();
    restoreMissing(localStorage, values);
  } catch {
    // Ohne Zweitkopie startet die App mit dem, was da ist
  }
}
