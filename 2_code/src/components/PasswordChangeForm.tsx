import React, { useState } from 'react';
import { AppSettings } from '../types';
import { changeOwnPassword, OWN_PASSWORD_MIN_LENGTH } from '../utils/auth';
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
  onChanged,
  onCancel,
}) => {
  const [oldPassword, setOldPassword] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (password !== repeat) {
      setError('Die beiden Passwörter sind nicht gleich.');
      return;
    }
    setBusy(true);
    setError(null);
    const errorReason = await changeOwnPassword(
      settings,
      username,
      currentPassword ?? oldPassword,
      password,
    );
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
      {error && <Notice tone="no">{error}</Notice>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button disabled={busy} onClick={onCancel}>
          Abbrechen
        </Button>
        <Button
          type="submit"
          variant="primary"
          isLoading={busy}
          disabled={!password || !repeat || (currentPassword === undefined && !oldPassword)}
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
};
