/** Teile des Konten-Bereichs (AdminAccountsTab): eine Zeile pro Konto und die Fenster. */
import React, { useMemo, useState } from 'react';
import { MemberAccount } from '../types';
import {
  buildCredentialsText,
  downloadText,
  sortAccountsByName,
  generateRandomMemberPassword,
  PB_MIN_PASSWORD_LENGTH,
  toServerEmail,
} from '../utils/auth';
import { clubMailProblem } from '../utils/accountMail';
import { buildMemberUsername } from '../data/defaultData';
import { Button } from './ui/Button';
import { Field, fieldClass, Notice } from './ui/Field';
import { Modal } from './ui/Modal';
import { askConfirm, showMessage } from './ui/dialogs';

export const selectedClass = 'border-fg bg-raised font-semibold ring-1 ring-fg';

/** Ergebnis, wenn mehrere Passwörter auf einmal gesetzt oder Konten angelegt werden */
export interface BulkResult {
  name: string;
  username: string;
  password?: string;
  error?: string;
}

export const AccountRow: React.FC<{
  account: MemberAccount;
  newPassword?: string;
  onSetPassword: (password: string) => Promise<boolean>;
  onToggleDisabled: () => void;
  onDelete: () => void;
  /** Nur wenn der Server E-Mails senden kann */
  onEditEmail?: () => void;
  onInvite?: () => void;
}> = ({
  account,
  newPassword,
  onSetPassword,
  onToggleDisabled,
  onDelete,
  onEditEmail,
  onInvite,
}) => {
  const [open, setOpen] = useState<'password' | 'edit' | null>(null);
  const [password, setPassword] = useState('');
  const [copied, setCopied] = useState(false);

  function toggle(next: 'password' | 'edit') {
    setPassword(next === 'password' ? generateRandomMemberPassword() : '');
    setOpen(open === next ? null : next);
  }

  function copy() {
    void navigator.clipboard.writeText(buildCredentialsText(account, newPassword));
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  }

  return (
    <li className="flex flex-col gap-3 border-b border-line px-4 py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="min-w-0 flex-1 basis-60">
          <p className="text-[17px] font-semibold wrap-anywhere">{account.name}</p>
          <p className="text-[15px] text-muted wrap-anywhere">{account.username}</p>
          {onEditEmail && !account.hasRealEmail && (
            <p className="text-[15px] text-warn">E-Mail-Adresse noch nicht bestätigt</p>
          )}
        </div>
        <p className="min-w-0 flex-1 basis-48 text-[15px] text-muted">
          {account.isDisabled ? (
            <strong className="text-no">Gesperrt</strong>
          ) : account.mustChangePassword ? (
            'Vorläufiges Passwort, noch nicht angemeldet'
          ) : (
            'Aktiv'
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button aria-expanded={open === 'password'} onClick={() => toggle('password')}>
            Neues Passwort
          </Button>
          <Button aria-expanded={open === 'edit'} onClick={() => toggle('edit')}>
            Bearbeiten
          </Button>
        </div>
      </div>

      {newPassword && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-control p-3">
          <p className="min-w-0 flex-1 basis-60">
            Vorläufiges Passwort:{' '}
            <span className="font-mono font-semibold break-all select-all">{newPassword}</span>
          </p>
          <Button onClick={copy}>{copied ? 'Kopiert' : 'Zugangsdaten kopieren'}</Button>
        </div>
      )}

      {open === 'password' && (
        <form
          className="flex flex-wrap items-end gap-2 border-t border-line pt-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (password.trim().length < PB_MIN_PASSWORD_LENGTH) {
              showMessage(
                `Das Passwort muss mindestens ${PB_MIN_PASSWORD_LENGTH} Zeichen haben.`,
                'no',
              );
              return;
            }
            if (await onSetPassword(password.trim())) setOpen(null);
          }}
        >
          <div className="min-w-0 flex-1 basis-64">
            <Field
              label={`Neues Passwort für ${account.name}`}
              hint="Ist vorläufig: Bei der nächsten Anmeldung legt die Person ein eigenes fest."
            >
              <input
                type="text"
                required
                autoFocus
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${fieldClass} font-mono`}
              />
            </Field>
          </div>
          <Button className="min-h-12" onClick={() => setPassword(generateRandomMemberPassword())}>
            Zufälliges erzeugen
          </Button>
          <Button type="submit" variant="primary" className="min-h-12">
            Passwort speichern
          </Button>
        </form>
      )}

      {open === 'edit' && (
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          {!newPassword && (
            <Button onClick={copy}>{copied ? 'Kopiert' : 'Zugangsdaten kopieren'}</Button>
          )}
          {onEditEmail && !account.isDisabled && (
            <Button onClick={onEditEmail}>E-Mail-Adresse ändern</Button>
          )}
          {onInvite && account.hasRealEmail && !account.isDisabled && (
            <Button onClick={onInvite}>Link per E-Mail senden</Button>
          )}
          <Button variant={account.isDisabled ? 'secondary' : 'no'} onClick={onToggleDisabled}>
            {account.isDisabled ? 'Entsperren' : 'Sperren'}
          </Button>
          <Button variant="no" onClick={onDelete}>
            Konto löschen
          </Button>
        </div>
      )}
    </li>
  );
};

export const CreateAccountModal: React.FC<{
  existing: MemberAccount[];
  onClose: () => void;
  /** Der Server kann E-Mails senden: Einladung statt vorläufigem Passwort */
  canSendMail: boolean;
  onCreate: (name: string, username: string, password: string, byMail: boolean) => Promise<void>;
}> = ({ existing, canSendMail, onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [password, setPassword] = useState(generateRandomMemberPassword());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Mit Einladung zählt das echte Postfach, der Vorschlag aus dem Namen lässt sich ändern
  const [byMail, setByMail] = useState(canSendMail);
  const [email, setEmail] = useState<string | null>(null);

  const suggested = name.trim() ? buildMemberUsername(name) : '';
  const mailAddress = email ?? suggested;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim().replace(/\s+/g, ' ');
    // Ohne Einladung ergibt sich der Benutzername aus dem Namen, damit niemand raten muss
    const finalUsername = byMail ? mailAddress.trim().toLowerCase() : toServerEmail(suggested);
    if (!cleanName) return;
    const mailProblem = byMail ? clubMailProblem(finalUsername) : null;
    if (mailProblem) {
      setError(mailProblem);
      return;
    }
    if (
      existing.some((a) => a.name.toLocaleLowerCase('de') === cleanName.toLocaleLowerCase('de'))
    ) {
      setError(
        'Diesen Namen gibt es schon. Bitte ergänze ihn, damit man die Personen unterscheiden kann.',
      );
      return;
    }
    if (existing.some((a) => a.username === finalUsername)) {
      setError('Diesen Benutzernamen gibt es schon.');
      return;
    }
    if (!byMail && password.trim().length < PB_MIN_PASSWORD_LENGTH) {
      setError(`Das Passwort muss mindestens ${PB_MIN_PASSWORD_LENGTH} Zeichen haben.`);
      return;
    }
    setBusy(true);
    setError(null);
    // Mit Einladung kennt niemand das vorläufige Passwort, der Link ersetzt es
    await onCreate(
      cleanName,
      finalUsername,
      byMail ? generateRandomMemberPassword() : password.trim(),
      byMail,
    );
    setBusy(false);
  }

  return (
    <Modal title="Konto anlegen" subtitle="Rolle: Mitglied" maxWidth="lg" onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="Vor- und Nachname" hint="Jeder Name darf nur einmal vorkommen.">
          <input
            type="text"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={fieldClass}
          />
        </Field>
        {canSendMail && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0"
              checked={byMail}
              onChange={(e) => setByMail(e.target.checked)}
            />
            Einladung per E-Mail senden
          </label>
        )}
        {byMail ? (
          <Field
            label="E-Mail-Adresse"
            hint="Die Vereinsadresse der Person. Sie bekommt einen Link und legt ihr Passwort selbst fest."
          >
            <input
              type="email"
              required
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              value={mailAddress}
              onChange={(e) => setEmail(e.target.value)}
              className={fieldClass}
            />
          </Field>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <span className="text-[15px] text-muted">Benutzername</span>
              <span className="font-mono text-[15px]">
                {suggested || 'ergibt sich aus dem Namen (vorname.nachname)'}
              </span>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1 basis-56">
                <Field
                  label="Vorläufiges Passwort"
                  hint="Bei der ersten Anmeldung legt die Person ein eigenes fest."
                >
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${fieldClass} font-mono`}
                  />
                </Field>
              </div>
              <Button
                className="min-h-12"
                onClick={() => setPassword(generateRandomMemberPassword())}
              >
                Neues erzeugen
              </Button>
            </div>
          </>
        )}
        {error && <Notice tone="no">{error}</Notice>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose}>Abbrechen</Button>
          <Button type="submit" variant="primary" isLoading={busy}>
            {byMail ? 'Anlegen und einladen' : 'Konto anlegen'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export const BulkPasswordPicker: React.FC<{
  members: MemberAccount[];
  busy: boolean;
  onClose: () => void;
  onConfirm: (targets: MemberAccount[]) => void;
}> = ({ members, busy, onClose, onConfirm }) => {
  const sorted = useMemo(() => sortAccountsByName(members), [members]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const chosen = sorted.filter((a) => selected.has(a.id));

  return (
    <Modal
      title="Neue Passwörter"
      subtitle="Die ausgewählten Personen bekommen ein neues vorläufiges Passwort. Ihr bisheriges gilt dann nicht mehr."
      maxWidth="lg"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Abbrechen</Button>
          <Button
            variant="primary"
            disabled={chosen.length === 0}
            isLoading={busy}
            onClick={() => onConfirm(chosen)}
          >
            Für {chosen.length} setzen
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() =>
              setSelected(
                new Set(
                  sorted.filter((a) => a.mustChangePassword && !a.isDisabled).map((a) => a.id),
                ),
              )
            }
          >
            Alle, die sich noch nie angemeldet haben
          </Button>
          <Button
            onClick={() =>
              setSelected(new Set(sorted.filter((a) => !a.isDisabled).map((a) => a.id)))
            }
          >
            Alle aktiven
          </Button>
          <Button onClick={() => setSelected(new Set())}>Keine</Button>
        </div>
        <div className="max-h-80 overflow-y-auto rounded-lg border border-line">
          {sorted.map((account) => (
            <label
              key={account.id}
              className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2"
            >
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0"
                checked={selected.has(account.id)}
                onChange={(e) =>
                  setSelected((prev) => {
                    const next = new Set(prev);
                    if (e.target.checked) next.add(account.id);
                    else next.delete(account.id);
                    return next;
                  })
                }
              />
              <span className="min-w-0 flex-1 wrap-anywhere">{account.name}</span>
              {account.isDisabled && <span className="text-[15px] text-muted">Gesperrt</span>}
            </label>
          ))}
        </div>
      </div>
    </Modal>
  );
};

export const BulkResultModal: React.FC<{
  title: string;
  results: BulkResult[];
  onClose: () => void;
}> = ({ title, results, onClose }) => {
  const succeeded = results.filter((r) => r.password);
  const failed = results.filter((r) => r.error);
  const [saved, setSaved] = useState(false);
  const text = succeeded.map((r) => buildCredentialsText(r, r.password)).join('\n');

  async function close() {
    if (
      succeeded.length > 0 &&
      !saved &&
      !(await askConfirm({
        message:
          'Die Passwörter werden nur jetzt angezeigt. Ohne Datei oder Kopie musst du später neue setzen.',
        confirmLabel: 'Trotzdem schließen',
        danger: true,
      }))
    )
      return;
    onClose();
  }

  return (
    <Modal
      title={title}
      subtitle={`${succeeded.length} erfolgreich${failed.length ? `, ${failed.length} fehlgeschlagen` : ''}`}
      maxWidth="2xl"
      onClose={() => void close()}
      footer={
        <>
          <Button
            disabled={succeeded.length === 0}
            onClick={() => {
              void navigator.clipboard.writeText(text);
              setSaved(true);
              showMessage('Zugangsdaten kopiert.', 'ok');
            }}
          >
            Alle kopieren
          </Button>
          <Button
            variant="primary"
            disabled={succeeded.length === 0}
            onClick={() => {
              downloadText(`Zugangsdaten-${new Date().toISOString().slice(0, 10)}.txt`, text);
              setSaved(true);
            }}
          >
            Als Datei speichern
          </Button>
          <Button onClick={() => void close()}>Fertig</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Notice tone="info">
          Gib jeder Person nur ihre eigenen Zugangsdaten weiter. Bei der ersten Anmeldung legt sie
          ein eigenes Passwort fest. Lösche die Datei danach.
        </Notice>
        {failed.length > 0 && (
          <Notice tone="no">
            Nicht geklappt: {failed.map((r) => `${r.name} (${r.error})`).join(', ')}
          </Notice>
        )}
        <ul className="rounded-lg border border-line">
          {succeeded.map((r) => (
            <li
              key={r.username}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-3 py-2 last:border-b-0"
            >
              <span className="min-w-0 flex-1 basis-48 font-semibold wrap-anywhere">{r.name}</span>
              <span className="min-w-0 basis-56 text-[15px] text-muted wrap-anywhere">
                {r.username}
              </span>
              <span className="font-mono font-semibold select-all">{r.password}</span>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
};
