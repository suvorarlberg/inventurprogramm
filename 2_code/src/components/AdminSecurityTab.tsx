import React from 'react';
import {
  Check,
  Download,
  Copy,
  QrCode,
  Printer,
  Database,
  Sparkles,
  RefreshCw,
  ShieldCheck,
  KeyRound,
  Smartphone,
  FileText,
  AlertTriangle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { AppSettings } from '../types';
import { POCKETBASE_COLLECTIONS_INFO } from '../utils/pocketbaseSync';
import { getOtpAuthUrl } from '../utils/totp';
import type { AdminState } from './AdminView.state';

/** Admin-Bereich „settings“, aus AdminView.tsx herausgelöst. */
export const AdminSecurityTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const {
    activeAllowedMembers,
    activeMemberAccounts,
    backupCodesAuthInput,
    backupCodesError,
    backupCodesUnlocked,
    changePassword2FACode,
    changePasswordError,
    changePasswordLoading,
    confirmAdminPassword,
    copiedActiveBackupCodes,
    copiedDraftBackupCodes,
    copiedLink,
    copiedSecret,
    copiedSql,
    directConfirmPassword,
    directNewPassword,
    directOldPassword,
    directPasswordError,
    disable2FACode,
    disable2FAError,
    disable2FALoading,
    draftBackupCodes,
    draftSecret,
    handleChangePasswordDirect,
    handleChangePasswordWith2FA,
    handleConfirmTotpSetup,
    handleCopyBackupCodes,
    handleDisable2FA,
    handleDownloadBackupCodes,
    handleRegenerateBackupCodes,
    handleStartTotpSetup,
    handleUnlockBackupCodesView,
    isSyncing,
    newAdminPassword,
    onManualSync,
    onUpdateSettings,
    setBackupCodesAuthInput,
    setBackupCodesError,
    setChangePassword2FACode,
    setChangePasswordError,
    setConfirmAdminPassword,
    setCopiedActiveBackupCodes,
    setCopiedDraftBackupCodes,
    setCopiedLink,
    setCopiedSecret,
    setCopiedSql,
    setDirectConfirmPassword,
    setDirectNewPassword,
    setDirectOldPassword,
    setDisable2FACode,
    setDisable2FAError,
    setNewAdminPassword,
    setPrintMode,
    setSettingsForm,
    setSetupCodeInput,
    setShowBackupCodesManager,
    setShowChangePassword,
    setShowDisable2FA,
    setTotpSetupActive,
    settings,
    settingsForm,
    setupCodeInput,
    setupError,
    shareUrl,
    showBackupCodesManager,
    showBanner,
    showChangePassword,
    showDisable2FA,
    totpSetupActive,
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
              // Passwort & 2FA-E-Mail sind ausschließlich über den 2FA-Bereich änderbar
              const safeSettings: AppSettings = {
                ...settingsForm,
                adminPassword: settings.adminPassword,
                adminEmail: settings.adminEmail,
                allowedMembers: activeAllowedMembers,
                memberAccounts: activeMemberAccounts,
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

          {/* 2FA-Geschützter Bereich: Admin-Passwort & 2FA-Schutz */}
          <div className="pt-5 border-t border-line space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-fg text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-ok" />
                <span>Admin-Passwort & 2-Faktor-Authentifizierung (2FA)</span>
              </h4>
              {settings.twoFactor?.enabled ? (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-accent-500/15 text-ok border border-ok font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-ok" />
                  <span>2FA Aktiv (Authenticator-App)</span>
                </span>
              ) : (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-warn/15 text-warn border border-warn font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-warn" />
                  <span>Nicht aktiviert</span>
                </span>
              )}
            </div>

            {!settings.twoFactor?.enabled ? (
              /* =========================================================
                     FALL 1: 2FA NOCH NICHT AKTIV
                     ========================================================= */
              <div className="space-y-4">
                {!totpSetupActive ? (
                  <div className="p-4 rounded-lg bg-page border border-line space-y-4">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-accent-500/15 border border-control flex items-center justify-center shrink-0 mt-0.5">
                        <Smartphone className="w-5 h-5 text-fg" />
                      </div>
                      <div className="space-y-1">
                        <h5 className="font-bold text-fg text-xs sm:text-sm">
                          2FA per Authentifizierungs-App einrichten
                        </h5>
                        <p className="text-xs text-fg leading-relaxed">
                          Schütze den Admin-Bereich vor unbefugtem Zugriff mit einem standardmäßigen
                          6-stelligen Code aus deiner Authenticator-App (z. B.{' '}
                          <strong>Google Authenticator</strong>, <strong>Apple Passwörter</strong>,{' '}
                          <strong>Microsoft Authenticator</strong>, <strong>1Password</strong>).
                          Zusätzlich erhältst du <strong>10 Offline-Ersatzcodes</strong> für den
                          Notfall.
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 flex flex-col sm:flex-row gap-2">
                      <button
                        type="button"
                        onClick={handleStartTotpSetup}
                        className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-xs sm:text-sm cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>2FA jetzt einrichten (QR-Code + 10 Ersatzcodes)</span>
                      </button>
                    </div>

                    {/* Direktes Ändern des Admin-Passworts, solange 2FA noch nicht aktiv ist */}
                    <div className="pt-4 border-t border-line space-y-3">
                      <span className="text-xs font-semibold text-muted block">
                        Alternativ: Admin-Passwort direkt ändern (ohne 2FA)
                      </span>
                      {directPasswordError && (
                        <div className="p-2.5 rounded-lg bg-no/15 border border-no text-xs text-no">
                          {directPasswordError}
                        </div>
                      )}
                      <form
                        onSubmit={handleChangePasswordDirect}
                        className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                      >
                        <input
                          type="password"
                          required
                          value={directOldPassword}
                          onChange={(e) => setDirectOldPassword(e.target.value)}
                          placeholder="Bisheriges Passwort"
                          className="px-3.5 py-2 rounded-lg bg-panel border border-control text-xs sm:text-sm text-fg"
                        />
                        <input
                          type="password"
                          required
                          value={directNewPassword}
                          onChange={(e) => setDirectNewPassword(e.target.value)}
                          placeholder="Neues Passwort"
                          className="px-3.5 py-2 rounded-lg bg-panel border border-control text-xs sm:text-sm text-fg"
                        />
                        <div className="flex gap-2">
                          <input
                            type="password"
                            required
                            value={directConfirmPassword}
                            onChange={(e) => setDirectConfirmPassword(e.target.value)}
                            placeholder="Wiederholen"
                            className="flex-1 px-3.5 py-2 rounded-lg bg-panel border border-control text-xs sm:text-sm text-fg"
                          />
                          <button
                            type="submit"
                            className="px-3 py-2 rounded-lg bg-raised hover:bg-raised text-fg font-semibold text-xs cursor-pointer shrink-0"
                          >
                            Speichern
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                ) : (
                  /* SETUP-WIZARD: QR-Code + 10 Ersatzcodes + 6-stellige Bestätigung */
                  <div className="p-5 rounded-lg bg-page border border-control space-y-6">
                    <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                      <h5 className="font-bold text-fg text-sm flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-fg" />
                        <span>2FA-Einrichtung: Authenticator-App & 10 Ersatzcodes</span>
                      </h5>
                      <button
                        type="button"
                        onClick={() => setTotpSetupActive(false)}
                        className="text-xs text-muted hover:text-fg cursor-pointer"
                      >
                        Abbrechen
                      </button>
                    </div>

                    {setupError && (
                      <div className="p-3 rounded-lg bg-no/15 border border-no text-xs text-no">
                        {setupError}
                      </div>
                    )}

                    {/* Schritt 1: QR-Code & Manueller Schlüssel */}
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-accent-500 text-on-accent font-black text-xs flex items-center justify-center">
                          1
                        </span>
                        <span className="font-bold text-fg text-xs sm:text-sm">
                          QR-Code in deiner Authenticator-App scannen
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-lg bg-panel border border-line">
                        <div className="bg-white p-3 rounded-lg shrink-0">
                          <QRCodeSVG
                            value={getOtpAuthUrl(draftSecret, 'Admin', settings.clubName)}
                            size={160}
                            bgColor="#ffffff"
                            fgColor="#020617"
                            level="M"
                          />
                        </div>
                        <div className="space-y-3 flex-1 text-center sm:text-left">
                          <p className="text-xs text-fg leading-relaxed">
                            Öffne deine bevorzugte Authentifizierungs-App (z. B. Google
                            Authenticator, Apple Passwörter / iCloud-Schlüsselbund, 1Password,
                            Microsoft Authenticator) und scanne diesen QR-Code.
                          </p>
                          <div className="p-3 rounded-lg bg-page border border-line text-left space-y-1.5">
                            <span className="text-[10px] uppercase font-bold text-muted tracking-wider block">
                              Manueller Einrichtungsschlüssel (Secret)
                            </span>
                            <div className="flex items-center justify-between gap-2">
                              <code className="text-xs sm:text-sm font-mono font-bold text-fg tracking-widest break-all">
                                {draftSecret.match(/.{1,4}/g)?.join(' ') || draftSecret}
                              </code>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(draftSecret);
                                  setCopiedSecret(true);
                                  setTimeout(() => setCopiedSecret(false), 2500);
                                }}
                                className="p-1.5 rounded-lg bg-raised hover:bg-raised text-xs text-fg flex items-center gap-1 cursor-pointer shrink-0"
                                title="Schlüssel kopieren"
                              >
                                {copiedSecret ? (
                                  <Check className="w-3.5 h-3.5 text-ok" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span className="text-[11px]">
                                  {copiedSecret ? 'Kopiert' : 'Kopieren'}
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Schritt 2: 10 Ersatzcodes sichern */}
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-warn text-on-accent font-black text-xs flex items-center justify-center">
                          2
                        </span>
                        <span className="font-bold text-fg text-xs sm:text-sm">
                          Deine 10 Notfall-Ersatzcodes sichern
                        </span>
                      </div>

                      <div className="p-3.5 rounded-lg bg-warn/10 border border-warn text-xs text-warn flex items-start gap-2.5 leading-relaxed">
                        <AlertTriangle className="w-4 h-4 text-warn shrink-0 mt-0.5" />
                        <span>
                          <strong>Wichtig:</strong> Speichere diese 10 Ersatzcodes jetzt an einem
                          sicheren Ort ab (z. B. in deiner Passwort-App, drucke sie aus oder lade
                          die Datei herunter). Jeder Ersatzcode kann genau <strong>einmal</strong>{' '}
                          als Notfall-Schlüssel verwendet werden, falls du dein Smartphone verlierst
                          oder keinen Zugriff darauf hast.
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {draftBackupCodes.map((bc, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-lg bg-panel border border-line text-center space-y-0.5"
                          >
                            <span className="text-[10px] text-muted font-semibold block">
                              #{idx + 1}
                            </span>
                            <span className="font-mono font-bold text-fg text-xs sm:text-sm tracking-wider">
                              {bc.code}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyBackupCodes(draftBackupCodes, setCopiedDraftBackupCodes)
                          }
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-panel hover:bg-raised border border-control text-xs font-semibold text-fg cursor-pointer"
                        >
                          {copiedDraftBackupCodes ? (
                            <Check className="w-4 h-4 text-ok" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                          <span>
                            {copiedDraftBackupCodes
                              ? '10 Ersatzcodes kopiert!'
                              : 'Alle 10 Ersatzcodes kopieren'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadBackupCodes(draftBackupCodes)}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-panel hover:bg-raised border border-control text-xs font-semibold text-fg cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>Als Textdatei herunterladen (.txt)</span>
                        </button>
                      </div>
                    </div>

                    {/* Schritt 3: Bestätigungscode zur Aktivierung */}
                    <form
                      onSubmit={handleConfirmTotpSetup}
                      className="space-y-3 pt-3 border-t border-line"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-accent-500 text-on-accent font-black text-xs flex items-center justify-center">
                          3
                        </span>
                        <span className="font-bold text-fg text-xs sm:text-sm">
                          Aktivierung mit 6-stelligem Code aus deiner Authenticator-App bestätigen
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          required
                          maxLength={8}
                          value={setupCodeInput}
                          onChange={(e) => setSetupCodeInput(e.target.value)}
                          placeholder="z.B. 123456"
                          className="flex-1 px-4 py-2.5 rounded-lg bg-panel border border-accent-500 text-sm font-mono font-bold tracking-widest text-center text-fg focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={!setupCodeInput.trim()}
                          className="px-6 py-2.5 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-50"
                        >
                          2FA jetzt aktivieren
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            ) : (
              /* =========================================================
                     FALL 2: 2FA IST BEREITS AKTIV
                     ========================================================= */
              <div className="p-4 rounded-lg bg-page border border-line space-y-4">
                {/* Statusübersicht */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-panel border border-line">
                    <span className="text-muted block mb-0.5">Admin-Passwort:</span>
                    <span className="font-bold text-fg tracking-widest text-sm">••••••••••••</span>
                    <span className="text-[11px] text-ok block mt-0.5 font-medium">
                      Durch 2FA geschützt
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-panel border border-line">
                    <span className="text-muted block mb-0.5">Authenticator-App:</span>
                    <span className="font-bold text-fg text-sm">Aktiv (TOTP)</span>
                    <span className="text-[11px] text-muted block mt-0.5">
                      6-stelliger Bestätigungscode
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-panel border border-line">
                    <span className="text-muted block mb-0.5">Verfügbare Ersatzcodes:</span>
                    {(() => {
                      const total = settings.twoFactor?.backupCodes?.length || 10;
                      const active = (settings.twoFactor?.backupCodes || []).filter(
                        (c) => !c.used,
                      ).length;
                      const isLow = active <= 2;
                      return (
                        <>
                          <span className={`font-bold text-sm ${isLow ? 'text-warn' : 'text-ok'}`}>
                            {active} von {total} verfügbar
                          </span>
                          <span className="text-[11px] text-muted block mt-0.5">
                            {isLow ? 'Achtung: Bald aufgebraucht!' : 'Für Offline-/Notfall-Login'}
                          </span>
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* Aktionsleiste */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowChangePassword((prev) => !prev);
                      setShowBackupCodesManager(false);
                      setShowDisable2FA(false);
                      setChangePasswordError(null);
                    }}
                    className={`flex items-center gap-1.5 py-2 px-3.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                      showChangePassword
                        ? 'bg-accent-500 text-on-accent'
                        : 'bg-panel hover:bg-raised text-fg border border-control'
                    }`}
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>Admin-Passwort ändern</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowBackupCodesManager((prev) => !prev);
                      setShowChangePassword(false);
                      setShowDisable2FA(false);
                      setBackupCodesError(null);
                    }}
                    className={`flex items-center gap-1.5 py-2 px-3.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                      showBackupCodesManager
                        ? 'bg-accent-500 text-on-accent'
                        : 'bg-panel hover:bg-raised text-fg border border-control'
                    }`}
                  >
                    <FileText className="w-4 h-4" />
                    <span>Ersatzcodes anzeigen & verwalten</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowDisable2FA((prev) => !prev);
                      setShowChangePassword(false);
                      setShowBackupCodesManager(false);
                      setDisable2FAError(null);
                    }}
                    className="flex items-center gap-1.5 py-2 px-3 rounded-lg bg-panel hover:bg-no/10 text-muted hover:text-no border border-line hover:border-no text-xs font-medium cursor-pointer ml-auto"
                  >
                    <span>2FA deaktivieren</span>
                  </button>
                </div>

                {/* Panel 1: Passwort mit 2FA ändern */}
                {showChangePassword && (
                  <form
                    onSubmit={handleChangePasswordWith2FA}
                    className="p-4 rounded-lg bg-panel border border-control space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h6 className="font-bold text-fg text-xs sm:text-sm flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-fg" />
                        <span>Neues Admin-Passwort festlegen (2FA-Autorisierung erforderlich)</span>
                      </h6>
                      <button
                        type="button"
                        onClick={() => setShowChangePassword(false)}
                        className="text-xs text-muted hover:text-fg cursor-pointer"
                      >
                        Schließen
                      </button>
                    </div>

                    {changePasswordError && (
                      <div className="p-2.5 rounded-lg bg-no/15 border border-no text-xs text-no">
                        {changePasswordError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs text-fg mb-1">Neues Admin-Passwort</label>
                        <input
                          type="password"
                          required
                          value={newAdminPassword}
                          onChange={(e) => setNewAdminPassword(e.target.value)}
                          placeholder="Mindestens 4 Zeichen..."
                          className="w-full px-3.5 py-2 rounded-lg bg-page border border-control text-sm text-fg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-fg mb-1">Passwort wiederholen</label>
                        <input
                          type="password"
                          required
                          value={confirmAdminPassword}
                          onChange={(e) => setConfirmAdminPassword(e.target.value)}
                          placeholder="Passwort wiederholen..."
                          className="w-full px-3.5 py-2 rounded-lg bg-page border border-control text-sm text-fg"
                        />
                      </div>
                    </div>

                    <div className="pt-1">
                      <label className="block text-xs text-fg mb-1 font-semibold">
                        6-stelliger Authenticator-Code ODER unbenutzter Ersatzcode (z.B. XXXX-XXXX)
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          required
                          value={changePassword2FACode}
                          onChange={(e) => setChangePassword2FACode(e.target.value)}
                          placeholder="Code eingeben..."
                          className="flex-1 px-3.5 py-2 rounded-lg bg-page border border-accent-500 text-sm text-fg font-mono font-bold"
                        />
                        <button
                          type="submit"
                          disabled={changePasswordLoading || !changePassword2FACode.trim()}
                          className="px-4 py-2 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-50"
                        >
                          {changePasswordLoading ? 'Prüfe...' : 'Neues Passwort speichern'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Panel 2: Ersatzcodes verwalten & einsehen */}
                {showBackupCodesManager && (
                  <div className="p-4 rounded-lg bg-panel border border-control space-y-4">
                    <div className="flex items-center justify-between">
                      <h6 className="font-bold text-fg text-xs sm:text-sm flex items-center gap-2">
                        <FileText className="w-4 h-4 text-fg" />
                        <span>10 Offline-Ersatzcodes verwalten</span>
                      </h6>
                      <button
                        type="button"
                        onClick={() => setShowBackupCodesManager(false)}
                        className="text-xs text-muted hover:text-fg cursor-pointer"
                      >
                        Schließen
                      </button>
                    </div>

                    {!backupCodesUnlocked ? (
                      /* Autorisierung vor Einsicht der Codes */
                      <form onSubmit={handleUnlockBackupCodesView} className="space-y-3">
                        <p className="text-xs text-fg leading-relaxed">
                          Zum Schutz deiner Ersatzcodes: Bitte bestätige mit einem{' '}
                          <strong>6-stelligen Authenticator-Code</strong> oder einem Ersatzcode:
                        </p>
                        {backupCodesError && (
                          <div className="p-2.5 rounded-lg bg-no/15 border border-no text-xs text-no">
                            {backupCodesError}
                          </div>
                        )}
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            required
                            value={backupCodesAuthInput}
                            onChange={(e) => setBackupCodesAuthInput(e.target.value)}
                            placeholder="6-stelliger Code oder Ersatzcode..."
                            className="flex-1 px-3.5 py-2 rounded-lg bg-page border border-control text-sm text-fg font-mono"
                          />
                          <button
                            type="submit"
                            className="px-4 py-2 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-xs sm:text-sm cursor-pointer"
                          >
                            Ersatzcodes anzeigen
                          </button>
                        </div>
                      </form>
                    ) : (
                      /* Freigeschaltete Ersatzcodes-Liste */
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          {(settings.twoFactor?.backupCodes || []).map((bc, idx) => (
                            <div
                              key={idx}
                              className={`p-2.5 rounded-lg border text-center space-y-0.5 ${
                                bc.used
                                  ? 'bg-page border-line text-muted line-through opacity-60'
                                  : 'bg-page border-ok text-ok'
                              }`}
                            >
                              <span className="text-[10px] text-muted font-semibold block">
                                #{idx + 1}
                              </span>
                              <span className="font-mono font-bold text-xs sm:text-sm tracking-wider">
                                {bc.code}
                              </span>
                              <span className="text-[9px] block">
                                {bc.used ? 'Bereits verwendet' : 'Gültig'}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyBackupCodes(
                                  settings.twoFactor?.backupCodes || [],
                                  setCopiedActiveBackupCodes,
                                )
                              }
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-page hover:bg-raised border border-control text-xs text-fg font-semibold cursor-pointer"
                            >
                              {copiedActiveBackupCodes ? (
                                <Check className="w-3.5 h-3.5 text-ok" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedActiveBackupCodes ? 'Kopiert!' : 'Codes kopieren'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadBackupCodes(settings.twoFactor?.backupCodes || [])
                              }
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-page hover:bg-raised border border-control text-xs text-fg font-semibold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Herunterladen (.txt)</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={handleRegenerateBackupCodes}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-warn/15 hover:bg-warn/25 border border-warn text-xs text-warn font-semibold cursor-pointer ml-auto"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>10 neue Ersatzcodes generieren</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Panel 3: 2FA deaktivieren */}
                {showDisable2FA && (
                  <form
                    onSubmit={handleDisable2FA}
                    className="p-4 rounded-lg bg-no/10 border border-no space-y-3"
                  >
                    <h6 className="font-bold text-no text-xs sm:text-sm flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-no" />
                      <span>2-Faktor-Authentifizierung wirklich deaktivieren?</span>
                    </h6>
                    <p className="text-xs text-fg leading-relaxed">
                      Wenn du 2FA deaktivierst, ist dein Admin-Passwort nicht mehr durch Handy-Codes
                      oder Ersatzcodes abgesichert. Zur Bestätigung gib bitte einen aktuellen
                      6-stelligen Code oder Ersatzcode ein:
                    </p>
                    {disable2FAError && (
                      <div className="p-2.5 rounded-lg bg-no/20 border border-no text-xs text-no">
                        {disable2FAError}
                      </div>
                    )}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        value={disable2FACode}
                        onChange={(e) => setDisable2FACode(e.target.value)}
                        placeholder="6-stelliger Code oder Ersatzcode..."
                        className="flex-1 px-3.5 py-2 rounded-lg bg-page border border-no text-sm text-fg font-mono"
                      />
                      <button
                        type="submit"
                        disabled={disable2FALoading || !disable2FACode.trim()}
                        className="px-4 py-2 rounded-lg bg-no hover:bg-no/90 text-fg font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-50"
                      >
                        {disable2FALoading ? 'Deaktiviere...' : 'Jetzt 2FA deaktivieren'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowDisable2FA(false)}
                        className="px-3.5 py-2 rounded-lg bg-raised hover:bg-raised text-xs text-fg cursor-pointer"
                      >
                        Abbrechen
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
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
