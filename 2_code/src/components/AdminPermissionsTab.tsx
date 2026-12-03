import React from 'react';
import { Plus, Trash2, ShieldCheck, Search } from 'lucide-react';
import { MemberAccount } from '../types';
import type { AdminState } from './AdminView.state';

/** Admin-Bereich „permissions“, aus AdminView.tsx herausgelöst. */
export const AdminPermissionsTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const {
    activeMemberAccounts,
    adminAccessQuery,
    adminDashboardSuggestions,
    adminDashboardUsernames,
    handleToggleAdminDashboardAccess,
    setAdminAccessQuery,
  } = s;

  return (
    <div className="space-y-5 no-print">
      {/* Admin-Dashboard & Button Freischaltung (wie in SiP!) */}
      <div className="bg-panel border-2 border-warn rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-fg text-base flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-warn" />
              <span>Admin-Button & Dashboard-Freischaltung</span>
            </h3>
            <p className="text-xs text-muted mt-1">
              Bestimme hier, wer den <strong>Admin-Button im Header</strong> überhaupt sehen und
              aufrufen darf. Bei allen anderen Benutzern wird der Admin-Button komplett
              ausgeblendet!
            </p>
          </div>

          <span className="px-3 py-1 rounded-full bg-warn/15 border border-warn text-warn font-bold text-xs self-start sm:self-auto">
            {adminDashboardUsernames.length} Konto/Konten freigeschaltet
          </span>
        </div>

        {/* Suche nach Mitglied zum Freischalten */}
        <div className="relative">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={adminAccessQuery}
            onChange={(e) => setAdminAccessQuery(e.target.value)}
            placeholder="Mitglied suchen, um Admin-Button freizuschalten..."
            className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-page border border-control text-sm text-fg focus:border-fg focus:outline-none"
          />
        </div>

        {/* Vorschläge zum Hinzufügen */}
        {adminDashboardSuggestions.length > 0 && (
          <div className="p-3 rounded-lg bg-page border border-line space-y-1.5">
            <span className="text-[11px] font-semibold text-muted block mb-1">
              Klicken zum Freischalten:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {adminDashboardSuggestions.map((acc: MemberAccount) => (
                <button
                  key={acc.username}
                  type="button"
                  onClick={() => handleToggleAdminDashboardAccess(acc.username, true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-panel hover:bg-raised border border-control text-xs text-fg cursor-pointer transition hover:border-warn"
                >
                  <Plus className="w-3.5 h-3.5 text-warn" />
                  <span className="font-medium">{acc.name}</span>
                  <span className="text-[10px] text-muted">({acc.username})</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Aktuell freigeschaltete Konten */}
        <div className="space-y-2 pt-2">
          <span className="text-xs font-semibold text-fg block">
            Aktuell freigeschaltete Konten für den Admin-Button:
          </span>
          {adminDashboardUsernames.length === 0 ? (
            <div className="p-3.5 rounded-lg bg-page border border-line text-xs text-muted">
              Keine zusätzlichen Konten freigeschaltet. Nur der zentrale Admin-Account sieht den
              Admin-Button.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {adminDashboardUsernames.map((username: string) => {
                const acc = activeMemberAccounts.find((a) => a.username === username);
                const displayName = acc?.name || username;
                return (
                  <div
                    key={username}
                    className="flex items-center justify-between p-3 rounded-lg bg-page border border-warn text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-fg block truncate">{displayName}</span>
                      <span className="font-mono text-[11px] text-warn truncate block">
                        {username}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleAdminDashboardAccess(username, false)}
                      className="p-1.5 rounded-lg text-muted hover:text-no hover:bg-no/15 transition cursor-pointer ml-2"
                      title="Admin-Freischaltung aufheben"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
