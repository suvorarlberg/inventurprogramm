import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';

/**
 * Update der Android-App. Webseite und APK werden zusammen veröffentlicht. Ist die installierte
 * Android-App älter als die veröffentlichte Webseite (version.json), gibt es also eine neue APK. Den
 * Download und die Installation macht AppUpdatePlugin.java.
 */
interface AppUpdatePlugin {
  getInfo(): Promise<{ versionName: string }>;
  downloadAndInstall(): Promise<void>;
  addListener(
    event: 'downloadProgress',
    listener: (progress: { percent: number }) => void,
  ): Promise<PluginListenerHandle>;
}

export const AppUpdate = registerPlugin<AppUpdatePlugin>('AppUpdate');

/** Vergleicht Versionen wie 2.10.0 und 2.9.3 Stelle für Stelle */
export function isNewerVersion(candidate: string, installed: string): boolean {
  const parse = (version: string) => version.split('.').map((part) => parseInt(part, 10) || 0);
  const a = parse(candidate);
  const b = parse(installed);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

/** Veröffentlichte Version vom Server, null ohne Empfang (und beim lokalen Entwickeln) */
async function fetchPublishedVersion(): Promise<string | null> {
  try {
    const response = await fetch('./version.json', { cache: 'no-store' });
    const { version } = (await response.json()) as { version?: unknown };
    return response.ok && typeof version === 'string' ? version : null;
  } catch {
    return null;
  }
}

/**
 * Neue Version für die installierte Android-App, sonst null. Im Browser und in älteren Apps immer null.
 * `loadedVersion` ist die Version der gerade geladenen Webseite. Sie gilt, wenn version.json fehlt.
 */
export async function findUpdate(loadedVersion: string): Promise<string | null> {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('AppUpdate')) return null;
  try {
    const [{ versionName }, published] = await Promise.all([
      AppUpdate.getInfo(),
      fetchPublishedVersion(),
    ]);
    // Bei schwachem Empfang kann version.json aus dem Speicher kommen und älter sein
    const newest =
      published && isNewerVersion(published, loadedVersion) ? published : loadedVersion;
    return newest && isNewerVersion(newest, versionName) ? newest : null;
  } catch {
    return null;
  }
}

/** Fehlercodes aus AppUpdatePlugin.java als Text für die Meldung */
export function describeUpdateError(err: unknown): string {
  switch ((err as { code?: unknown })?.code) {
    case 'DOWNLOAD':
      return 'Das Update konnte nicht geladen werden. Bitte mit gutem Empfang noch einmal versuchen.';
    case 'NOT_NEWER':
      return 'Die neue Version steht noch nicht bereit. Bitte in ein paar Minuten noch einmal versuchen.';
    case 'SIGNATURE':
      return 'Dieses Update lässt sich nicht über die installierte App installieren. Bitte die App nicht löschen, bevor alle Buchungen synchronisiert sind, und beim Admin melden.';
    default:
      return 'Das Update konnte nicht installiert werden. Bitte später noch einmal versuchen.';
  }
}
