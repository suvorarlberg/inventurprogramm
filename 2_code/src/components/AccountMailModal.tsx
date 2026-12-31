import React, { useState } from 'react';
import { AppSettings, MemberAccount } from '../types';
import { clubMailProblem, setAccountEmail } from '../utils/accountMail';
import { describeAccountError } from '../utils/auth';
import { Button } from './ui/Button';
import { fieldClass, Notice } from './ui/Field';
import { Modal } from './ui/Modal';

/**
 * Echte E-Mail-Adressen bestätigen, für ein Mitglied oder viele. Dabei geht keine E-Mail hinaus.
 * Vorgeschlagen wird die bisherige Adresse, bestätigen muss sie ein Mensch.
 */
export const AccountMailModal: React.FC<{
  settings: AppSettings;
  members: MemberAccount[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}> = ({ settings, members: initial, onClose, onSaved }) => {
  // Die Liste bleibt stehen, auch wenn die Konten im Hintergrund neu geladen werden
  const [members] = useState(initial);
  const [emails, setEmails] = useState<Record<string, string>>(() =>
    Object.fromEntries(members.map((m) => [m.id, m.username])),
  );
  const [chosen, setChosen] = useState<Set<string>>(
    () => new Set(members.length === 1 ? [members[0].id] : []),
  );
  const [errors, setErrors] = useState<Map<string, string>>(new Map());
  const [done, setDone] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const targets = members.filter((m) => chosen.has(m.id) && !done.has(m.id));

  function choose(id: string, on: boolean) {
    setChosen((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problems = new Map<string, string>();
    for (const m of targets) {
      const problem = clubMailProblem(emails[m.id]);
      if (problem) problems.set(m.id, problem);
    }
    setErrors(problems);
    if (problems.size > 0 || targets.length === 0) return;

    setBusy(true);
    const saved: string[] = [];
    for (const m of targets) {
      try {
        await setAccountEmail(settings, m.id, emails[m.id]);
        saved.push(m.id);
      } catch (err) {
        problems.set(m.id, describeAccountError(err));
      }
    }
    setDone((prev) => new Set([...prev, ...saved]));
    setErrors(new Map(problems));
    setBusy(false);
    await onSaved();
  }

  return (
    <Modal
      title={members.length === 1 ? `E-Mail-Adresse von ${members[0].name}` : 'E-Mail-Adressen'}
      maxWidth="2xl"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <p className="text-[15px] text-muted">
          Prüfe, ob es das Postfach wirklich gibt. Danach kann die Person ihr Passwort selbst
          zurücksetzen. Es geht jetzt keine E-Mail hinaus, und das bisherige Passwort gilt weiter.
          Änderst du eine Adresse, sag der Person Bescheid: Sie meldet sich ab dann damit an.
        </p>
        {members.length > 1 && (
          <div>
            <Button disabled={busy} onClick={() => setChosen(new Set(members.map((m) => m.id)))}>
              Alle auswählen
            </Button>
          </div>
        )}
        <ul className="rounded-lg border border-line">
          {members.map((m) => (
            <li
              key={m.id}
              className="flex flex-col gap-2 border-b border-line px-3 py-3 last:border-b-0"
            >
              {members.length > 1 && (
                <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0"
                    checked={chosen.has(m.id)}
                    disabled={busy || done.has(m.id)}
                    onChange={(e) => choose(m.id, e.target.checked)}
                  />
                  <span className="wrap-anywhere">{m.name}</span>
                </label>
              )}
              <input
                type="email"
                aria-label={`E-Mail-Adresse von ${m.name}`}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="off"
                disabled={busy || done.has(m.id)}
                value={emails[m.id]}
                onChange={(e) => {
                  setEmails((prev) => ({ ...prev, [m.id]: e.target.value }));
                  choose(m.id, true);
                  setErrors((prev) => new Map([...prev].filter(([id]) => id !== m.id)));
                }}
                className={fieldClass}
              />
              {done.has(m.id) && <p className="text-[15px] text-ok">Gespeichert</p>}
              {errors.has(m.id) && <Notice tone="no">{errors.get(m.id)}</Notice>}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose}>{done.size > 0 ? 'Fertig' : 'Abbrechen'}</Button>
          <Button type="submit" variant="primary" disabled={targets.length === 0} isLoading={busy}>
            {members.length === 1 ? 'Speichern' : `Für ${targets.length} bestätigen`}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
