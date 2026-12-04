import React from 'react';
import { Check, Copy, QrCode, Printer, Database, Sparkles, RefreshCw } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { AppSettings } from '../types';
import { POCKETBASE_COLLECTIONS_INFO } from '../utils/pocketbaseSync';
import type { AdminState } from './AdminView.state';
import { Notice } from './ui/Field';

/** Admin-Bereich „settings“, aus AdminView.tsx herausgelöst. */
export const AdminSecurityTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const {
    copiedLink,
    copiedSql,
    isSyncing,
    onManualSync,
    onUpdateSettings,
    setCopiedLink,
    setCopiedSql,
    setPrintMode,
    setSettingsForm,
    settings,
    settingsForm,
    shareUrl,
    showBanner,
  } = s;

  return (
    <div className="space-y-5 no-print">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-panel border border-line rounded-lg p-5 space-y-5">
          <div>
            <h3 className="font-bold text-fg text-base flex items-center gap-2">
              <Database className="w-5 h-5 text-fg" />
              <span>PocketBase Server-Datenbank für Multi-Geräte-Sync</span>
            </h3>
            <p className="text-xs text-muted mt-1">
              Alle Geräte synchronisieren den Kellerbestand, Buchungen und Zugangsdaten über euren
              eigenen PocketBase-Server (Standard:{' '}
              <code className="text-fg">https://api.keller.schuelerunion-vorarlberg.at</code>).
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-fg mb-1">PocketBase API-URL</label>
              <input
                type="url"
                value={settingsForm.pocketbaseUrl}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, pocketbaseUrl: e.target.value })
                }
                placeholder="https://api.keller.schuelerunion-vorarlberg.at"
                className="w-full px-3.5 py-2 rounded-lg bg-page border border-control text-sm text-fg"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(POCKETBASE_COLLECTIONS_INFO);
                  setCopiedSql(true);
                  setTimeout(() => setCopiedSql(false), 3000);
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-raised hover:bg-raised text-xs font-semibold text-fg border border-control cursor-pointer"
              >
                {copiedSql ? <Check className="w-4 h-4 text-ok" /> : <Copy className="w-4 h-4" />}
                <span>
                  {copiedSql
                    ? 'PocketBase-Struktur kopiert!'
                    : 'Collections-Übersicht für PocketBase kopieren'}
                </span>
              </button>

              {settings.pocketbaseUrl && (
                <button
                  type="button"
                  onClick={onManualSync}
                  disabled={isSyncing}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-accent-500/20 hover:bg-accent-500/30 text-xs font-semibold text-ok border border-ok cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>Jetzt mit PocketBase synchronisieren</span>
                </button>
              )}
            </div>
          </div>

          {/* Optionale KI-Erkennung */}
          <div className="pt-4 border-t border-line space-y-3">
            <h4 className="font-bold text-fg text-sm flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-warn" />
              <span>Optionale KI-Unterstützung für Freitext-Erkennung</span>
            </h4>
            <p className="text-xs text-muted">
              Die lokale Texterkennung funktioniert bereits komplett kostenlos und offline. Optional
              kannst du zusätzlich einen Gemini- oder OpenAI-API-Key hinterlegen.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={settingsForm.aiProvider}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    aiProvider: e.target.value as 'gemini' | 'openai',
                  })
                }
                className="px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
              >
                <option value="gemini">Google Gemini API</option>
                <option value="openai">OpenAI API</option>
              </select>
              <input
                type="password"
                value={settingsForm.aiApiKey}
                onChange={(e) => setSettingsForm({ ...settingsForm, aiApiKey: e.target.value })}
                placeholder="Optionaler API-Key..."
                className="sm:col-span-2 px-3.5 py-2 rounded-lg bg-page border border-control text-sm text-fg"
              />
            </div>
          </div>

          {/* Vereinsname */}
          <div className="pt-4 border-t border-line space-y-3">
            <h4 className="font-bold text-fg text-sm">Vereinsname</h4>
            <div>
              <label className="block text-xs text-fg mb-1">Name des Vereins / Kellers</label>
              <input
                type="text"
                value={settingsForm.clubName}
                onChange={(e) => setSettingsForm({ ...settingsForm, clubName: e.target.value })}
                className="w-full px-3.5 py-2 rounded-lg bg-page border border-control text-sm text-fg"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              // Namensliste, Rechte und Kellerlisten ändern sich nur an ihrer eigenen Stelle
              const safeSettings: AppSettings = {
                ...settingsForm,
                allowedMembers: settings.allowedMembers,
                memberPermissions: settings.memberPermissions,
                adminCanDownloadApp: settings.adminCanDownloadApp,
                memberOverrides: settings.memberOverrides,
                projectLists: settings.projectLists || [],
              };
              onUpdateSettings(safeSettings);
              showBanner('Einstellungen und Datenbank-Verbindung gespeichert!');
            }}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-sm cursor-pointer"
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>Allgemeine Einstellungen speichern</span>
          </button>

          <Notice tone="info">
            Passwörter und Rollen liegen sicher in PocketBase. Mitglieder verwaltest du unter
            „Mitglieder“. Admin-Passwörter ändert der Superuser im PocketBase-Dashboard.
          </Notice>
        </div>

        {/* QR-Code für die Kellertür & Handy-Einladung */}
        <div className="lg:col-span-5 bg-panel border border-line rounded-lg p-5 flex flex-col items-center text-center space-y-4 self-start">
          <div className="flex items-center gap-2 text-fg font-bold text-base">
            <QrCode className="w-5 h-5 text-fg" />
            <span>QR-Code für Kellertür & Mitglieder-Handys</span>
          </div>
          <p className="text-xs text-muted">
            Wenn Mitglieder diesen QR-Code scannen, öffnet sich die App direkt verbunden mit eurer
            Vereins-Datenbank. Auf iPhone & Android kann sie über „Zum Home-Bildschirm“ als echte
            App installiert werden.
          </p>

          <div className="p-4 bg-white rounded-lg">
            <QRCodeSVG value={shareUrl} size={190} />
          </div>

          <div className="flex flex-wrap justify-center gap-2 w-full">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(shareUrl);
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 3000);
              }}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-raised hover:bg-raised text-xs font-semibold text-fg border border-control cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-4 h-4 text-ok" />
                  <span>Link kopiert!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-fg" />
                  <span>Einladungs-Link kopieren</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setPrintMode('door_qr');
                setTimeout(() => window.print(), 50);
              }}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-accent-500 hover:bg-accent-400 text-xs font-bold text-on-accent cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Aushang drucken</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
