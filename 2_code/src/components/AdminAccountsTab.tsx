import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { MemberAccount } from '../types';
import {
  buildCredentialsText,
  createAccount,
  deleteAccount,
  describeAccountError,
  downloadText,
  findNamesWithoutAccount,
  generateRandomMemberPassword,
  listAccounts,
  PB_MIN_PASSWORD_LENGTH,
  setAccountPassword,
  toServerEmail,
  updateAccount,
} from '../utils/auth';
import { buildMemberUsername } from '../data/defaultData';
import type { AdminState } from './AdminView.state';
import { Button } from './ui/Button';
import { Field, fieldClass, Notice } from './ui/Field';
import { Modal } from './ui/Modal';
import { RoleBadge } from './ui/RoleBadge';
import { askConfirm, showMessage } from './ui/dialogs';

const selectedClass = 'border-fg bg-raised font-semibold ring-1 ring-fg';

type Filter = 'all' | 'active' | 'pending' | 'disabled';

/** Ergebnis, wenn mehrere Passwörter auf einmal gesetzt oder Konten angelegt werden */
interface BulkResult {
  name: string;
  username: string;
  password?: string;
  error?: string;
}

function compareByLastName(a: string, b: string): number {
  const last = (name: string) => name.trim().split(/\s+/).pop() ?? name;
  return last(a).localeCompare(last(b), 'de') || a.localeCompare(b, 'de');
}

/** Konten wie in SiP: anlegen, Passwort neu setzen, sperren und löschen. Admins ändert nur der Superuser. */
export const AdminAccountsTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const { settings, onUpdateSettings, currentAccount } = s;
  const [accounts, setAccounts] = useState<MemberAccount[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  // Nur in dieser Ansicht neu gesetzte Passwörter, damit man sie einmal weitergeben kann
  const [newPasswords, setNewPasswords] = useState<Record<string, string>>({});
  const [showCreate, setShowCreate] = useState(false);
  const [bulk, setBulk] = useState<{ title: string; results: BulkResult[] } | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [showBulkPicker, setShowBulkPicker] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listAccounts(settings);
      setAccounts(list);
      setLoadError(null);
      // Die Namensliste fürs Buchen folgt den Konten, damit man Namen nicht zweimal pflegt
      const names = list
        .filter((a) => !a.isDisabled)
        .map((a) => a.name)
        .sort((a, b) => a.localeCompare(b, 'de'));
      const current = [...(settings.allowedMembers ?? [])].sort((a, b) => a.localeCompare(b, 'de'));
      const hasMembers = list.some((a) => a.role === 'mitglied');
      if (hasMembers && names.join('\n') !== current.join('\n')) {
        onUpdateSettings({ ...settings, allowedMembers: names });
      }
    } catch (err) {
      setLoadError(describeAccountError(err));
    } finally {
      setLoading(false);
    }
  }, [settings, onUpdateSettings]);

  useEffect(() => {
    void reload();
    // Nur beim Öffnen laden, danach über „Neu laden“ oder nach jeder Änderung
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const members = useMemo(() => (accounts ?? []).filter((a) => a.role === 'mitglied'), [accounts]);
  const admins = useMemo(() => (accounts ?? []).filter((a) => a.role === 'admin'), [accounts]);
  const missing = useMemo(
    () => (accounts ? findNamesWithoutAccount(settings.allowedMembers ?? [], accounts) : []),
    [accounts, settings.allowedMembers],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('de');
    return members
      .filter((a) => {
        if (filter === 'active' && (a.isDisabled || a.mustChangePassword)) return false;
        if (filter === 'pending' && !a.mustChangePassword) return false;
        if (filter === 'disabled' && !a.isDisabled) return false;
        return !q || a.name.toLocaleLowerCase('de').includes(q) || a.username.includes(q);
      })
      .sort(
        (a, b) =>
          Number(Boolean(a.isDisabled)) - Number(Boolean(b.isDisabled)) ||
          compareByLastName(a.name, b.name),
      );
  }, [members, filter, search]);

  /** Führt eine Änderung auf dem Server aus und lädt danach die Konten neu. */
  async function run(change: () => Promise<void>, success: string): Promise<boolean> {
    try {
      await change();
      showMessage(success, 'ok');
      return true;
    } catch (err) {
      showMessage(`Fehler: ${describeAccountError(err)}`, 'no');
      return false;
    } finally {
      await reload();
    }
  }

  /** Legt Konten an oder setzt Passwörter, eins nach dem anderen. Bricht beim ersten Fehler nicht ab. */
  async function runBulk(
    title: string,
    targets: { name: string; username: string; id?: string }[],
  ) {
    setBulkBusy(true);
    const results: BulkResult[] = [];
    for (const target of targets) {
      const password = generateRandomMemberPassword();
      try {
        if (target.id) await setAccountPassword(settings, target.id, password);
        else await createAccount(settings, target, password);
        results.push({ name: target.name, username: target.username, password });
      } catch (err) {
        results.push({
          name: target.name,
          username: target.username,
          error: describeAccountError(err),
        });
      }
    }
    setNewPasswords((prev) => ({
      ...prev,
      ...Object.fromEntries(
        results.filter((r) => r.password).map((r) => [r.username, r.password!]),
      ),
    }));
    setBulkBusy(false);
    setBulk({ title, results });
    await reload();
  }

  async function handleImport() {
    const ok = await askConfirm({
      title: 'Konten anlegen',
      message: `Für ${missing.length} ${missing.length === 1 ? 'Person' : 'Personen'} aus der bisherigen Namensliste wird ein Konto mit vorläufigem Passwort angelegt. Danach bekommst du eine Liste zum Weitergeben.`,
      confirmLabel: 'Konten anlegen',
    });
    if (ok) await runBulk('Neue Konten', missing);
  }

  if (accounts === null) {
    return (
      <section className="flex flex-col gap-4 rounded-lg border border-line bg-panel p-5 no-print">
        <h2 className="text-[21px] font-bold">Konten</h2>
        {loadError ? (
          <>
            <Notice tone="no">Die Konten konnten nicht geladen werden: {loadError}</Notice>
            <div>
              <Button onClick={() => void reload()} isLoading={loading}>
                Erneut versuchen
              </Button>
            </div>
          </>
        ) : (
          <p className="text-muted">Konten werden geladen …</p>
        )}
      </section>
    );
  }

  const filters: [Filter, string, number][] = [
    ['all', 'Alle', members.length],
    ['active', 'Aktiv', members.filter((a) => !a.isDisabled && !a.mustChangePassword).length],
    ['pending', 'Noch nicht angemeldet', members.filter((a) => a.mustChangePassword).length],
    ['disabled', 'Gesperrt', members.filter((a) => a.isDisabled).length],
  ];

  return (
    <div className="flex flex-col gap-5 no-print">
      <section className="flex flex-col gap-4 rounded-lg border border-line bg-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[21px] font-bold">Konten</h2>
            <p className="text-[15px] text-muted">
              {members.length} {members.length === 1 ? 'Mitglied' : 'Mitglieder'}, {admins.length}{' '}
              {admins.length === 1 ? 'Admin' : 'Admins'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              aria-label="Konten neu laden"
              title="Neu laden"
              onClick={() => void reload()}
              isLoading={loading}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button onClick={() => setShowBulkPicker(true)} disabled={members.length === 0}>
              Neue Passwörter
            </Button>
            <Button variant="primary" onClick={() => setShowCreate(true)}>
              Konto anlegen
            </Button>
          </div>
        </div>

        {loadError && <Notice tone="no">{loadError}</Notice>}

        {missing.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-warn p-3">
            <p className="min-w-0 flex-1 basis-64 text-warn">
              {missing.length} {missing.length === 1 ? 'Person' : 'Personen'} aus der bisherigen
              Namensliste {missing.length === 1 ? 'hat' : 'haben'} noch kein Konto und{' '}
              {missing.length === 1 ? 'kann' : 'können'} sich nicht anmelden.
            </p>
            <Button variant="primary" onClick={() => void handleImport()} isLoading={bulkBusy}>
              Konten anlegen
            </Button>
          </div>
        )}

        <Field label="Suchen">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name oder Benutzername"
            className={fieldClass}
          />
        </Field>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Konten filtern">
          {filters.map(([value, label, count]) => (
            <Button
              key={value}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={filter === value ? selectedClass : ''}
            >
              {label} ({count})
            </Button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <p className="text-muted">
            {members.length === 0
              ? 'Es gibt noch keine Mitglieder-Konten.'
              : 'Dazu gibt es kein Konto. Ändere die Suche oder den Filter.'}
          </p>
        ) : (
          <ul className="rounded-lg border border-line">
            {filtered.map((account) => (
              <AccountRow
                key={account.id}
                account={account}
                newPassword={newPasswords[account.username]}
                onSetPassword={async (password) => {
                  const ok = await run(
                    () => setAccountPassword(settings, account.id, password),
                    `Neues Passwort für „${account.name}“ gesetzt.`,
                  );
                  if (ok) setNewPasswords((prev) => ({ ...prev, [account.username]: password }));
                  return ok;
                }}
                onToggleDisabled={async () => {
                  const disable = !account.isDisabled;
                  if (
                    disable &&
                    !(await askConfirm({
                      message: `${account.name} kann sich danach nicht mehr anmelden. Buchungen bleiben erhalten.`,
                      confirmLabel: 'Sperren',
                      danger: true,
                    }))
                  )
                    return;
                  await run(
                    () => updateAccount(settings, account.id, { isDisabled: disable }),
                    disable
                      ? `„${account.name}“ ist gesperrt.`
                      : `„${account.name}“ ist wieder aktiv.`,
                  );
                }}
                onDelete={async () => {
                  if (
                    !(await askConfirm({
                      message: `Das Konto von ${account.name} wirklich löschen? Das lässt sich nicht rückgängig machen. Buchungen bleiben erhalten.`,
                      confirmLabel: 'Löschen',
                      danger: true,
                    }))
                  )
                    return;
                  await run(
                    () => deleteAccount(settings, account.id),
                    `Das Konto von „${account.name}“ ist gelöscht.`,
                  );
                }}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-lg border border-line bg-panel p-4 sm:p-5">
        <h2 className="text-[17px] font-bold">Admins</h2>
        <p className="text-[15px] text-muted">
          Admin-Konten legt der Superuser im PocketBase-Dashboard an und ändert sie dort, auch das
          Passwort. Über die App geht das bewusst nicht.
        </p>
        <ul className="rounded-lg border border-line">
          {admins.map((admin) => (
            <li
              key={admin.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-4 py-3 last:border-b-0"
            >
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold wrap-anywhere">
                  {admin.name}
                  {admin.id === currentAccount.id && (
                    <span className="font-normal text-muted"> (du)</span>
                  )}
                </p>
                <p className="text-[15px] text-muted wrap-anywhere">{admin.username}</p>
              </div>
              <RoleBadge role="admin" />
            </li>
          ))}
        </ul>
      </section>

      {showCreate && (
        <CreateAccountModal
          existing={accounts}
          onClose={() => setShowCreate(false)}
          onCreate={async (name, username, password) => {
            const ok = await run(
              () => createAccount(settings, { name, username }, password),
              `Konto für „${name}“ angelegt.`,
            );
            if (ok) {
              setNewPasswords((prev) => ({ ...prev, [username]: password }));
              setShowCreate(false);
            }
          }}
        />
      )}

      {showBulkPicker && (
        <BulkPasswordPicker
          members={members}
          busy={bulkBusy}
          onClose={() => setShowBulkPicker(false)}
          onConfirm={async (targets) => {
            setShowBulkPicker(false);
            await runBulk('Neue Passwörter', targets);
          }}
        />
      )}

      {bulk && (
        <BulkResultModal title={bulk.title} results={bulk.results} onClose={() => setBulk(null)} />
      )}
    </div>
  );
};

const AccountRow: React.FC<{
  account: MemberAccount;
  newPassword?: string;
  onSetPassword: (password: string) => Promise<boolean>;
  onToggleDisabled: () => void;
  onDelete: () => void;
}> = ({ account, newPassword, onSetPassword, onToggleDisabled, onDelete }) => {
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

const CreateAccountModal: React.FC<{
  existing: MemberAccount[];
  onClose: () => void;
  onCreate: (name: string, username: string, password: string) => Promise<void>;
}> = ({ existing, onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState(generateRandomMemberPassword());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggested = name.trim() ? buildMemberUsername(name) : '';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim().replace(/\s+/g, ' ');
    const finalUsername = toServerEmail(username.trim() || suggested);
    if (!cleanName) return;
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
    if (password.trim().length < PB_MIN_PASSWORD_LENGTH) {
      setError(`Das Passwort muss mindestens ${PB_MIN_PASSWORD_LENGTH} Zeichen haben.`);
      return;
    }
    setBusy(true);
    setError(null);
    await onCreate(cleanName, finalUsername, password.trim());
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
        <Field
          label="Benutzername (freiwillig)"
          hint={
            suggested
              ? `Leer lassen für ${suggested}`
              : 'Leer lassen, um ihn aus dem Namen zu erstellen.'
          }
        >
          <input
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={fieldClass}
          />
        </Field>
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
          <Button className="min-h-12" onClick={() => setPassword(generateRandomMemberPassword())}>
            Neues erzeugen
          </Button>
        </div>
        {error && <Notice tone="no">{error}</Notice>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose}>Abbrechen</Button>
          <Button type="submit" variant="primary" isLoading={busy}>
            Konto anlegen
          </Button>
        </div>
      </form>
    </Modal>
  );
};

const BulkPasswordPicker: React.FC<{
  members: MemberAccount[];
  busy: boolean;
  onClose: () => void;
  onConfirm: (targets: MemberAccount[]) => void;
}> = ({ members, busy, onClose, onConfirm }) => {
  const sorted = useMemo(
    () => [...members].sort((a, b) => compareByLastName(a.name, b.name)),
    [members],
  );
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

const BulkResultModal: React.FC<{ title: string; results: BulkResult[]; onClose: () => void }> = ({
  title,
  results,
  onClose,
}) => {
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
