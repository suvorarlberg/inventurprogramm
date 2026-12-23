import React, { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import { AppLockState, getAppLock, getReminders, setAppLock, setReminders } from '../utils/apple';
import { Modal } from './ui/Modal';
import { showMessage } from './ui/dialogs';

const errorCode = (err: unknown) => (err as { code?: unknown })?.code;

/** Knopf in der Kopfzeile der Apple-App: Sperre und Erinnerungen, beides nur für dieses Gerät */
export const AppleSettingsButton: React.FC<{ className: string }> = ({ className }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [lock, setLock] = useState<AppLockState | null>(null);
  const [remindersOn, setRemindersOn] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    getAppLock()
      .then(setLock)
      .catch(() => {});
    getReminders()
      .then(setRemindersOn)
      .catch(() => {});
  }, [isOpen]);

  async function toggleLock(enabled: boolean) {
    try {
      setLock(await setAppLock(enabled));
    } catch (err) {
      if (errorCode(err) === 'CANCELLED') return;
      showMessage(
        errorCode(err) === 'NO_PASSCODE'
          ? 'Richte zuerst in den Einstellungen des Geräts einen Code ein.'
          : 'Die Sperre konnte nicht geändert werden.',
        'no',
      );
    }
  }

  async function toggleReminders(enabled: boolean) {
    try {
      setRemindersOn(await setReminders(enabled));
    } catch (err) {
      showMessage(
        errorCode(err) === 'DENIED'
          ? 'Mitteilungen sind für diese App gesperrt. Erlaube sie in den Einstellungen des Geräts unter „Inventurprogramm“.'
          : 'Die Erinnerungen konnten nicht geändert werden.',
        'no',
      );
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={className}
        title="Einstellungen der App"
        aria-label="Einstellungen der App"
      >
        <Settings className="h-5 w-5" aria-hidden="true" />
      </button>
      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Einstellungen der App"
        subtitle="Gilt nur für dieses Gerät."
        maxWidth="md"
      >
        <div className="flex flex-col divide-y divide-line">
          <SettingRow
            label={lock ? `Mit ${lock.method} sperren` : 'App sperren'}
            hint="Die App öffnet sich dann nur mehr, wenn du dich ausweist."
            checked={lock?.enabled ?? false}
            disabled={!lock}
            onChange={(on) => void toggleLock(on)}
          />
          <SettingRow
            label="Erinnerungen"
            hint="14 Tage und 1 Tag, bevor etwas abläuft, und wenn ein Leihgerät, das du entnommen hast, nach 3, 7, 14 und 28 Tagen noch offen ist."
            checked={remindersOn}
            onChange={(on) => void toggleReminders(on)}
          />
          <p className="pt-3 text-[15px] text-muted">
            Widget und Erinnerungen zeigen den Stand, den die App zuletzt beim Öffnen hatte.
          </p>
        </div>
      </Modal>
    </>
  );
};

const SettingRow: React.FC<{
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, hint, checked, disabled, onChange }) => (
  <label className="flex min-h-11 cursor-pointer items-start gap-3 py-3">
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      className="mt-0.5 h-5 w-5 shrink-0 accent-accent-500"
    />
    <span>
      <span className="block font-semibold">{label}</span>
      <span className="block text-[15px] text-muted">{hint}</span>
    </span>
  </label>
);
