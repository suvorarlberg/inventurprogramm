import { AppSettings } from '../types';
import { errorStatus, responseField } from './auth';
import { getPocketBaseClient } from './pocketbaseSync';

/**
 * 2FA für das eigene Konto einrichten und ausschalten (server/pb_hooks/keller_twofactor.pb.js).
 * Läuft mit der Anmeldung der App. Fehler kommen als kurzer Text zurück.
 */

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function explain(err: unknown): string {
  switch (responseField(err, 'kellerTwoFactor')) {
    case 'invalid':
      return 'Dieser Code stimmt nicht. Nimm den aktuellen Code aus der App.';
    case 'already':
      return '2FA ist schon eingerichtet.';
    case 'admin_only':
      return '2FA gibt es nur für Admins.';
    case 'missing':
      return 'Bitte zuerst „2FA einrichten“ drücken.';
  }
  if (errorStatus(err) === 404) {
    return 'Der Server kennt 2FA noch nicht. Die Server-Dateien dafür sind noch nicht eingespielt.';
  }
  return 'Der Server ist gerade nicht erreichbar. Bitte versuche es später erneut.';
}

async function call<T>(
  settings: AppSettings,
  method: 'GET' | 'POST',
  path: string,
  body?: object,
): Promise<Result<T>> {
  const pb = getPocketBaseClient(settings);
  if (!pb) return { ok: false, error: 'Keine Verbindung zum Server eingestellt.' };
  try {
    const value = await pb.send<T>(path, { method, body, requestKey: null });
    return { ok: true, value };
  } catch (err) {
    return { ok: false, error: explain(err) };
  }
}

export function getTwoFactorStatus(settings: AppSettings) {
  return call<{ enabled: boolean }>(settings, 'GET', '/api/keller/2fa');
}

export function startTwoFactorSetup(settings: AppSettings) {
  return call<{ secret: string; uri: string }>(settings, 'POST', '/api/keller/2fa/setup');
}

export function enableTwoFactor(settings: AppSettings, code: string) {
  return call<{ enabled: boolean }>(settings, 'POST', '/api/keller/2fa/enable', {
    code: code.replace(/\s/g, ''),
  });
}

export function disableTwoFactor(settings: AppSettings, code: string) {
  return call<{ enabled: boolean }>(settings, 'POST', '/api/keller/2fa/disable', {
    code: code.replace(/\s/g, ''),
  });
}
