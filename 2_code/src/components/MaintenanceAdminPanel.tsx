import React, { useEffect, useState } from 'react';
import { Wrench } from 'lucide-react';
import { Button } from './ui/Button';
import { Field, fieldClass, Notice } from './ui/Field';
import {
  loginServerAdmin,
  MaintenanceError,
  MaintenanceState,
  saveMaintenance,
  useMaintenance,
} from '../utils/maintenance';

const ERROR_TEXT: Record<MaintenanceError, string> = {
  password: 'Das Passwort ist falsch.',
  forbidden: 'Dafür brauchst du ein Admin-Konto.',
  missing:
    'Auf dem Server fehlen noch die Dateien für den Wartungsmodus. Anleitung: server/README.md im Repository.',
  network: 'Der Server ist gerade nicht erreichbar. Bitte versuche es später erneut.',
};

/** Wartungsmodus schalten wie in SiP: jedes Mal mit einem Admin-Konto des Servers und Passwort. */
export const MaintenanceAdminPanel: React.FC = () => {
  const maintenance = useMaintenance();
  const [message, setMessage] = useState(maintenance.message);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [busy, setBusy] = useState<'toggle' | 'text' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // Text vom Server übernehmen, wenn er sich dort ändert
  useEffect(() => setMessage(maintenance.message), [maintenance.message]);

  async function submit(kind: 'toggle' | 'text') {
    if (busy) return;
    setError(null);
    setDone(null);
    if (!password) {
      setError('Bitte gib dein Passwort zur Bestätigung ein.');
      return;
    }
    setBusy(kind);
    const login = await loginServerAdmin(username, password, needsCode ? code : undefined);
    if (!login.client) {
      setBusy(null);
      setNeedsCode(Boolean(login.needsCode));
      setError(login.errorReason ?? ERROR_TEXT.network);
      return;
    }
    const changes: Partial<MaintenanceState> =
      kind === 'toggle' ? { active: !maintenance.active, message } : { message };
    const result = await saveMaintenance(login.client, password, changes);
    login.client.authStore.clear();
    setBusy(null);
    setCode('');
    if (!result.ok) {
      setError(ERROR_TEXT[result.error]);
      return;
    }
    setPassword('');
    setNeedsCode(false);
    setDone(
      kind === 'text'
        ? 'Der Text ist gespeichert.'
        : result.state.active
          ? 'Die Wartung ist eingeschaltet. Alle anderen sehen jetzt die Wartungsseite.'
          : 'Die Wartung ist ausgeschaltet. Alle können das Programm wieder benutzen.',
    );
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-line bg-panel p-5 text-fg">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-control bg-raised">
          <Wrench className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-lg font-bold">Wartungsmodus</h3>
          <p className="text-sm text-muted">Gilt sofort für alle Geräte</p>
        </div>
      </div>

      <Notice tone="info">
        <span
          aria-hidden="true"
          className={`mr-2 inline-block h-2.5 w-2.5 rounded-full border border-control ${
            maintenance.active ? 'bg-accent-500' : 'bg-transparent'
          }`}
        />
        {maintenance.active
          ? 'An: alle anderen sehen die Wartungsseite.'
          : 'Aus: alle können das Programm benutzen.'}
      </Notice>

      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit('toggle');
        }}
      >
        <Field
          label="Voraussichtliche Wiederverfügbarkeit"
          hint="Erscheint auf der Wartungsseite. Leer lassen, wenn es keinen Termin gibt."
        >
          <input
            type="text"
            maxLength={200}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className={fieldClass}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Admin-Konto">
            <input
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              placeholder="admin@schuelerunion.at"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Passwort zur Bestätigung">
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              className={fieldClass}
            />
          </Field>
        </div>
        {needsCode && (
          <Field label="Code aus der App oder Notfallcode">
            <input
              type="text"
              autoComplete="one-time-code"
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className={fieldClass}
            />
          </Field>
        )}
        {error && <Notice tone="no">{error}</Notice>}
        {done && <Notice tone="ok">{done}</Notice>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            isLoading={busy === 'text'}
            disabled={busy === 'toggle'}
            onClick={() => void submit('text')}
          >
            Nur Text speichern
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={busy === 'toggle'}
            disabled={busy === 'text'}
          >
            {maintenance.active ? 'Wartung ausschalten' : 'Wartung einschalten'}
          </Button>
        </div>
      </form>
    </section>
  );
};
