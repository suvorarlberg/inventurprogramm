import React, { useState } from 'react';
import { AppSettings } from '../types';
import { Check, X } from 'lucide-react';
import { changeOwnPassword, checkNewPassword, OWN_PASSWORD_MIN_LENGTH } from '../utils/auth';
import { Button } from './ui/Button';
import { Field, fieldClass, Notice } from './ui/Field';

interface PasswordChangeFormProps {
  settings: AppSettings;
  username: string;
  /** Bei der ersten Anmeldung schon bekannt (vorläufiges Passwort), sonst fragt das Formular danach */
  currentPassword?: string;
  title: string;
  description: string;
  submitLabel: string;
  /** Speichert auf einem anderen Weg, z. B. über einen Link. Sonst prüft der Server das bisherige Passwort. */
  submit?: (newPassword: string) => Promise<string | null>;
  onChanged: (newPassword: string) => void;
  onCancel: () => void;
}

/** Eigenes Passwort festlegen, wie in SiP. Der Server prüft das bisherige Passwort. */
export const PasswordChangeForm: React.FC<PasswordChangeFormProps> = ({
  settings,
  username,
  currentPassword,
  title,
  description,
  submitLabel,
  submit,
  onChanged,
  onCancel,
}) => {
  const [oldPassword, setOldPassword] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previousPassword = currentPassword ?? oldPassword;
  const rules = checkNewPassword(password, repeat, previousPassword);
  const unmet = rules.filter((r) => !r.met);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (currentPassword === undefined && !oldPassword) {
      setError('Bitte gib dein bisheriges Passwort ein.');
      return;
    }
    if (unmet.length > 0) {
      setError(
        `Das neue Passwort erfüllt noch nicht alle Anforderungen: ${unmet
          .map((r) => r.label)
          .join(', ')}.`,
      );
      return;
    }
    setBusy(true);
    setError(null);
    const errorReason = submit
      ? await submit(password)
      : await changeOwnPassword(settings, username, previousPassword, password);
    setBusy(false);
    if (errorReason) setError(errorReason);
    else onChanged(password);
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <div>
        <h2 className="text-[17px] font-bold">{title}</h2>
        <p className="mt-1 text-[15px] text-muted">{description}</p>
      </div>
      <input type="text" autoComplete="username" value={username} readOnly hidden />
      {currentPassword === undefined && (
        <Field label="Bisheriges Passwort">
          <input
            type="password"
            required
            autoComplete="current-password"
            autoFocus
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
            className={fieldClass}
          />
        </Field>
      )}
      <Field label="Neues Passwort" hint={`Mindestens ${OWN_PASSWORD_MIN_LENGTH} Zeichen.`}>
        <input
          type="password"
          required
          autoComplete="new-password"
          autoFocus={currentPassword !== undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={fieldClass}
        />
      </Field>
      <Field label="Neues Passwort wiederholen">
        <input
          type="password"
          required
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
          className={fieldClass}
        />
      </Field>
      <ul className="flex flex-col gap-1 text-[15px]" aria-label="Anforderungen an das Passwort">
        {rules.map((rule) => (
          <li
            key={rule.label}
            className={`flex items-center gap-2 ${rule.met ? 'text-ok' : 'text-muted'}`}
          >
            {rule.met ? (
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <X className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {rule.label}
              <span className="sr-only">{rule.met ? ': erfüllt' : ': noch nicht erfüllt'}</span>
            </span>
          </li>
        ))}
      </ul>
      {error && (
        <div role="alert">
          <Notice tone="no">{error}</Notice>
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button disabled={busy} onClick={onCancel}>
          Abbrechen
        </Button>
        <Button type="submit" variant="primary" isLoading={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
};
