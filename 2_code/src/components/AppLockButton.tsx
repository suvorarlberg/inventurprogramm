import React, { useEffect, useState } from 'react';
import { LockKeyhole, LockKeyholeOpen } from 'lucide-react';
import { AppLockState, getAppLock, setAppLock } from '../utils/apple';
import { askConfirm, showMessage } from './ui/dialogs';

/** Knopf in der Kopfzeile der Apple-App: Sperre mit Face ID, Touch ID oder Gerätecode */
export const AppLockButton: React.FC<{ className: string }> = ({ className }) => {
  const [lock, setLock] = useState<AppLockState | null>(null);

  useEffect(() => {
    getAppLock()
      .then(setLock)
      .catch(() => {});
  }, []);

  if (!lock) return null;
  const { enabled, method } = lock;
  const label = enabled ? `Sperre mit ${method} ausschalten` : `Mit ${method} sperren`;

  async function toggle() {
    const ok = await askConfirm({
      title: label,
      message: enabled
        ? 'Danach lässt sich die App wieder ohne Bestätigung öffnen.'
        : `Die App lässt sich dann nur mehr mit ${method} öffnen. Das gilt nur für dieses Gerät.`,
      confirmLabel: enabled ? 'Ausschalten' : 'Einschalten',
    });
    if (!ok) return;
    try {
      const next = await setAppLock(!enabled);
      setLock(next);
      showMessage(next.enabled ? 'Die App ist jetzt gesperrt.' : 'Die Sperre ist aus.', 'ok');
    } catch (err) {
      const code = (err as { code?: unknown })?.code;
      if (code === 'CANCELLED') return;
      showMessage(
        code === 'NO_PASSCODE'
          ? 'Richte zuerst in den Einstellungen des Geräts einen Code ein.'
          : 'Die Sperre konnte nicht geändert werden.',
        'no',
      );
    }
  }

  const Icon = enabled ? LockKeyhole : LockKeyholeOpen;
  return (
    <button
      type="button"
      onClick={() => void toggle()}
      className={className}
      title={label}
      aria-label={label}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
};
