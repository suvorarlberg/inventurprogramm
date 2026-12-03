import React from 'react';
import {
  Plus,
  Trash2,
  Check,
  Copy,
  RefreshCw,
  ShieldCheck,
  Search,
  Users,
  UserPlus,
} from 'lucide-react';
import { MemberAccount } from '../types';
import { generateRandomMemberPassword } from '../data/defaultData';
import type { AdminState } from './AdminView.state';

/** Admin-Bereich „users“, aus AdminView.tsx herausgelöst. */
export const AdminUsersTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const {
    activeMemberAccounts,
    adminDashboardUsernames,
    copiedCredentials,
    filteredMemberAccounts,
    handleAddAllowedMember,
    handleRemoveAllowedMember,
    handleSaveMemberPassword,
    memberPasswordDrafts,
    memberSearchQuery,
    newMemberName,
    setCopiedCredentials,
    setMemberPasswordDrafts,
    setMemberSearchQuery,
    setNewMemberName,
    settings,
    showBanner,
  } = s;

  return (
    <div className="space-y-5 no-print">
      {/* Zentraler Admin-Account Übersicht */}
      <div className="bg-panel border-2 border-ok rounded-lg p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-accent-500/15 border border-ok flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-ok" />
            </div>
            <div>
              <h3 className="font-bold text-fg text-base flex flex-wrap items-center gap-2">
                <span>Zentraler Admin-Account</span>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-accent-500/20 text-ok border border-ok font-bold">
                  Vollzugriff
                </span>
              </h3>
              <p className="text-xs text-fg mt-0.5">
                Mit diesem zentralen Admin-Account kannst du dich jederzeit direkt anmelden oder den
                Admin-Bereich entsperren.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-page px-3.5 py-2.5 rounded-lg border border-line text-xs">
            <div>
              <span className="text-muted block text-[10px]">Admin-Benutzername:</span>
              <code className="font-mono font-bold text-fg">
                {settings.adminUsername || 'admin@schuelerunion.at'}
              </code>
            </div>
            <span className="text-slate-700 mx-1">|</span>
            <div>
              <span className="text-muted block text-[10px]">Passwort:</span>
              <span className="font-mono font-bold text-ok">{settings.adminPassword}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Berechtigte Personen, Benutzernamen & Passwörter verwalten */}
      <div className="bg-panel border border-line rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-fg text-base flex items-center gap-2">
              <Users className="w-5 h-5 text-fg" />
              <span>Benutzerkonten & Login-Zugangsdaten ({activeMemberAccounts.length})</span>
            </h3>
            <p className="text-xs text-muted mt-1">
              Jede Person erhält automatisch den Benutzernamen{' '}
              <code className="text-fg">vorname.nachname@schuelerunion.at</code> und ein Passwort.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              const lines = activeMemberAccounts.map(
                (acc) => `${acc.name}\t${acc.username}\t${acc.password}`,
              );
              const text = `Name\tBenutzername\tPasswort\n${lines.join('\n')}`;
              navigator.clipboard.writeText(text);
              setCopiedCredentials(true);
              setTimeout(() => setCopiedCredentials(false), 3000);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-raised hover:bg-raised text-xs font-semibold text-fg border border-control cursor-pointer self-start sm:self-auto shrink-0"
          >
            {copiedCredentials ? (
              <>
                <Check className="w-4 h-4 text-ok" />
                <span className="text-ok">Alle Zugangsdaten kopiert!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Alle Zugangsdaten kopieren</span>
              </>
            )}
          </button>
        </div>

        {/* Suche & Neue Person anlegen */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={memberSearchQuery}
              onChange={(e) => setMemberSearchQuery(e.target.value)}
              placeholder="Person oder E-Mail durchsuchen..."
              className="w-full pl-9 pr-3.5 py-2 rounded-lg bg-page border border-control text-sm text-fg focus:border-fg focus:outline-none"
            />
          </div>

          <form onSubmit={handleAddAllowedMember} className="flex gap-2">
            <div className="relative flex-1">
              <UserPlus className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                placeholder="Neue Person anlegen (z. B. Max Mustermann)..."
                className="w-full pl-9 pr-3.5 py-2 rounded-lg bg-page border border-control text-sm text-fg focus:border-fg focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!newMemberName.trim()}
              className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-accent-500 hover:bg-accent-400 disabled:opacity-40 text-on-accent font-bold text-xs sm:text-sm cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Anlegen</span>
            </button>
          </form>
        </div>

        <div className="space-y-2 max-h-[440px] overflow-y-auto pr-1 pt-1">
          {filteredMemberAccounts.map((acc: MemberAccount) => {
            const draftPass =
              memberPasswordDrafts[acc.name] !== undefined
                ? memberPasswordDrafts[acc.name]
                : acc.password;
            const isModified =
              memberPasswordDrafts[acc.name] !== undefined &&
              memberPasswordDrafts[acc.name].trim() !== acc.password;

            return (
              <div
                key={acc.name}
                className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 p-3 rounded-lg bg-page border border-line text-xs sm:text-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-fg truncate flex items-center gap-2">
                    <span>{acc.name}</span>
                    {acc.isAdmin && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-warn/20 text-warn border border-warn font-bold">
                        👑 Admin
                      </span>
                    )}
                    {adminDashboardUsernames.includes(acc.username) && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent-500/20 text-fg border border-control font-semibold">
                        Admin-Button aktiv
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-fg font-mono break-all">{acc.username}</div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <span className="text-[11px] text-muted mr-1">Passwort:</span>
                  <input
                    type="text"
                    value={draftPass}
                    onChange={(e) =>
                      setMemberPasswordDrafts((prev) => ({
                        ...prev,
                        [acc.name]: e.target.value,
                      }))
                    }
                    className="w-32 sm:w-36 px-2.5 py-1.5 rounded-lg bg-panel border border-control focus:border-fg focus:outline-none font-mono text-xs text-ok font-semibold"
                    title="Passwort für diese Person (direkt einsehbar & änderbar)"
                  />

                  {isModified && (
                    <button
                      type="button"
                      onClick={() => handleSaveMemberPassword(acc.name, draftPass)}
                      className="px-2.5 py-1.5 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-xs flex items-center gap-1 cursor-pointer"
                      title="Neues Passwort speichern"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Speichern</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const rnd = generateRandomMemberPassword();
                      handleSaveMemberPassword(acc.name, rnd);
                    }}
                    className="p-1.5 rounded-lg bg-raised hover:bg-raised text-fg hover:text-fg transition cursor-pointer"
                    title="Neues zufälliges Passwort generieren"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        `Benutzername: ${acc.username}\nPasswort: ${acc.password}`,
                      );
                      showBanner(`Zugangsdaten von ${acc.name} in die Zwischenablage kopiert!`);
                    }}
                    className="p-1.5 rounded-lg bg-raised hover:bg-raised text-fg transition cursor-pointer"
                    title="Zugangsdaten dieser Person kopieren"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Soll „${acc.name}“ (${acc.username}) wirklich von der Liste der berechtigten Personen entfernt werden?`,
                        )
                      ) {
                        handleRemoveAllowedMember(acc.name);
                      }
                    }}
                    className="p-1.5 rounded-lg text-muted hover:text-no hover:bg-no/15 transition cursor-pointer"
                    title={`${acc.name} entfernen`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
