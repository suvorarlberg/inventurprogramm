import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { MemberAccount } from '../types';
import {
  createAccount,
  deleteAccount,
  describeAccountError,
  findNamesWithoutAccount,
  sortAccountsByName,
  generateRandomMemberPassword,
  listAccounts,
  setAccountPassword,
  updateAccount,
} from '../utils/auth';
import { isMailEnabled, membersWithoutMail, sendInvites } from '../utils/accountMail';
import { AccountMailModal } from './AccountMailModal';
import type { AdminState } from './AdminView.state';
import { Button } from './ui/Button';
import { Field, fieldClass, Notice } from './ui/Field';
import { RoleBadge } from './ui/RoleBadge';
import { askConfirm, showMessage } from './ui/dialogs';
import { useDelayedSearch } from '../hooks/useDelayedSearch';
import { SearchInput } from './ui/SearchInput';
import {
  AccountRow,
  BulkPasswordPicker,
  BulkResult,
  BulkResultModal,
  CreateAccountModal,
  selectedClass,
} from './AdminAccountsParts';

type Filter = 'all' | 'active' | 'pending' | 'disabled';

/** Konten wie in SiP: anlegen, Passwort neu setzen, sperren und löschen. Admins ändert nur der Superuser. */
export const AdminAccountsTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const { settings, onUpdateSettings, currentAccount } = s;
  const [accounts, setAccounts] = useState<MemberAccount[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const searchField = useDelayedSearch();
  const search = searchField.query;
  const [filter, setFilter] = useState<Filter>('all');
  // Nur in dieser Ansicht neu gesetzte Passwörter, damit man sie einmal weitergeben kann
  const [newPasswords, setNewPasswords] = useState<Record<string, string>>({});
  const [showCreate, setShowCreate] = useState(false);
  const [bulk, setBulk] = useState<{
    title: string;
    results: BulkResult[];
  } | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [showBulkPicker, setShowBulkPicker] = useState(false);
  const [canSendMail, setCanSendMail] = useState(false);
  const [mailTargets, setMailTargets] = useState<MemberAccount[] | null>(null);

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
    void isMailEnabled(settings).then(setCanSendMail);
    // Nur beim Öffnen laden, danach über „Neu laden“ oder nach jeder Änderung
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const members = useMemo(
    () => sortAccountsByName((accounts ?? []).filter((a) => a.role === 'mitglied')),
    [accounts],
  );
  const admins = useMemo(() => (accounts ?? []).filter((a) => a.role === 'admin'), [accounts]);
  const missing = useMemo(
    () => (accounts ? findNamesWithoutAccount(settings.allowedMembers ?? [], accounts) : []),
    [accounts, settings.allowedMembers],
  );

  const withoutMail = useMemo(
    () => (canSendMail ? membersWithoutMail(members) : []),
    [canSendMail, members],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('de');
    // Alphabetisch nach Namen, so wie sie angezeigt werden (members ist schon sortiert)
    return members.filter((a) => {
      if (filter === 'active' && (a.isDisabled || a.mustChangePassword)) return false;
      if (filter === 'pending' && !a.mustChangePassword) return false;
      if (filter === 'disabled' && !a.isDisabled) return false;
      return !q || a.name.toLocaleLowerCase('de').includes(q) || a.username.includes(q);
    });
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
        results.push({
          name: target.name,
          username: target.username,
          password,
        });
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

        {withoutMail.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line p-3">
            <p className="min-w-0 flex-1 basis-64">
              Bei {withoutMail.length} {withoutMail.length === 1 ? 'Mitglied' : 'Mitgliedern'} ist
              die E-Mail-Adresse noch nicht bestätigt. „Passwort vergessen“ geht dort erst danach.
            </p>
            <Button onClick={() => setMailTargets(withoutMail)}>Adressen bestätigen</Button>
          </div>
        )}

        <Field label="Suchen">
          <SearchInput
            type="search"
            key={searchField.revision}
            initialText={searchField.query}
            onType={searchField.type}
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
                  if (ok)
                    setNewPasswords((prev) => ({
                      ...prev,
                      [account.username]: password,
                    }));
                  return ok;
                }}
                onEditEmail={canSendMail ? () => setMailTargets([account]) : undefined}
                onInvite={
                  canSendMail
                    ? () =>
                        void run(async () => {
                          const failed = await sendInvites(settings, [account.id]);
                          if (failed.size > 0) throw new Error([...failed.values()][0]);
                        }, `Link an ${account.username} gesendet.`)
                    : undefined
                }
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
                    () =>
                      updateAccount(settings, account.id, {
                        isDisabled: disable,
                      }),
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
          canSendMail={canSendMail}
          onClose={() => setShowCreate(false)}
          onCreate={async (name, username, password, byMail) => {
            const ok = await run(
              async () => {
                const id = await createAccount(
                  settings,
                  { name, username, hasRealEmail: byMail },
                  password,
                );
                if (!byMail) return;
                const failed = await sendInvites(settings, [id]);
                if (failed.size > 0) {
                  throw new Error(
                    `Das Konto ist angelegt, aber die Einladung ging nicht hinaus (${failed.get(id)}). Sende sie über „Bearbeiten“ noch einmal.`,
                  );
                }
              },
              byMail
                ? `Konto für „${name}“ angelegt und Einladung an ${username} gesendet.`
                : `Konto für „${name}“ angelegt.`,
            );
            if (ok) {
              if (!byMail) setNewPasswords((prev) => ({ ...prev, [username]: password }));
              setShowCreate(false);
            }
          }}
        />
      )}

      {mailTargets && (
        <AccountMailModal
          settings={settings}
          members={mailTargets}
          onClose={() => setMailTargets(null)}
          onSaved={reload}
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
