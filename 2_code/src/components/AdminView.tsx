import React from 'react';
import {
  Lock,
  Unlock,
  ClipboardCheck,
  Package,
  FileSpreadsheet,
  Settings,
  QrCode,
  CheckCircle2,
  ShieldCheck,
  KeyRound,
  Users,
  Smartphone,
  AlertTriangle,
  ArrowLeft,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { buildLocationQrPayload } from '../utils/storageLocations';
import { QrScannerModal } from './QrScannerModal';
import { LocationAssignmentModal } from './LocationAssignmentModal';
import { MaintenanceAdminPanel } from './MaintenanceAdminPanel';
import { SubItemsModal } from './SubItemsModal';
import { CloneItemModal } from './CloneItemModal';
import { AdminViewProps, useAdminState } from './AdminView.state';
import { AdminInventoryTab } from './AdminInventoryTab';
import { AdminItemsTab } from './AdminItemsTab';
import { AdminLocationsTab } from './AdminLocationsTab';
import { AdminCsvTab } from './AdminCsvTab';
import { AdminUsersTab } from './AdminUsersTab';
import { AdminPermissionsTab } from './AdminPermissionsTab';
import { AdminSecurityTab } from './AdminSecurityTab';

export type { AdminViewProps } from './AdminView.state';

export const AdminView: React.FC<AdminViewProps> = (props) => {
  const s = useAdminState(props);
  const {
    activeCategories,
    adminQuickSpotItem,
    adminSelectedSpot,
    adminSpotScannerOpen,
    adminSubItemsParent,
    adminSubTab,
    buildInitialCountState,
    cloningItem,
    emergencyCodeInput,
    formScannerMode,
    handleConfirmClone,
    handleEmergencyBackupSubmit,
    handleLogin,
    handleTotpStepSubmit,
    isUnlocked,
    itemForm,
    items,
    loginStep,
    onAddSubItems,
    onAssignItemToParent,
    onDeleteItem,
    onLock,
    onUpdateItemLocation,
    onUpsertItem,
    passwordError,
    passwordInput,
    printLabelSize,
    printMode,
    printQrMode,
    setAdminQuickSpotItem,
    setAdminSelectedSpot,
    setAdminSpotScannerOpen,
    setAdminSubItemsParent,
    setAdminSubTab,
    setCloningItem,
    setCounts,
    setEmergencyCodeInput,
    setFormScannerMode,
    setItemForm,
    setLoginStep,
    setPasswordInput,
    setTotpCodeInput,
    setUnlockError,
    settings,
    shareUrl,
    showBanner,
    spotsToPrint,
    statusMessage,
    totpCodeInput,
    unlockError,
    unlockLoading,
  } = s;

  if (!isUnlocked) {
    return (
      <div className="max-w-md mx-auto my-8 bg-panel border border-line rounded-lg p-6 space-y-5">
        {/* Ebene 1: Passwort-Eingabe (Schritt 1) */}
        {loginStep === 'password' && (
          <>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-lg bg-accent-500/15 border border-control flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5 text-fg" />
              </div>
              <div>
                <h2 className="font-bold text-fg text-lg">Admin-Bereich entsperren</h2>
                <p className="text-xs text-muted">
                  {settings.twoFactor?.enabled
                    ? 'Schritt 1 von 2: Admin-Passwort eingeben'
                    : 'Passwortgeschützter Bereich für Erstinventur, Artikelpflege & Einstellungen'}
                </p>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-fg mb-1.5">Admin-Passwort</label>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Passwort"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-lg bg-page border border-control focus:border-fg focus:outline-none text-sm text-fg"
                />
                {passwordError && <p className="text-xs text-no mt-1.5">Falsches Passwort.</p>}
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-sm cursor-pointer"
              >
                {settings.twoFactor?.enabled ? (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>Weiter zu Schritt 2 (Handycode)</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4" />
                    <span>Admin-Bereich entsperren</span>
                  </>
                )}
              </button>

              {settings.twoFactor?.enabled && (
                <div className="pt-2 text-center border-t border-line">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginStep('emergency_backup');
                      setUnlockError(null);
                      setEmergencyCodeInput('');
                    }}
                    className="text-xs text-warn hover:text-warn hover:underline cursor-pointer flex items-center justify-center gap-1.5 w-full py-1"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Passwort vergessen? Mit Notfall-Ersatzcode entsperren</span>
                  </button>
                </div>
              )}
            </form>
          </>
        )}

        {/* Ebene 2: Handycode aus Authenticator-App (Schritt 2) */}
        {loginStep === 'totp' && (
          <>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-lg bg-accent-500/15 border border-ok flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5 text-ok" />
              </div>
              <div>
                <h2 className="font-bold text-fg text-lg">2-Faktor-Authentifizierung</h2>
                <p className="text-xs text-ok font-medium">
                  Schritt 2 von 2: 6-stelligen Handycode bestätigen
                </p>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-accent-500/10 border border-ok text-xs text-ok leading-relaxed flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-ok shrink-0" />
              <span>
                Passwort korrekt! Bitte gib den 6-stelligen Code aus deiner{' '}
                <strong>Authenticator-App</strong> ein:
              </span>
            </div>

            <form onSubmit={handleTotpStepSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-fg mb-1.5">
                  6-stelliger Code aus der Authenticator-App
                </label>
                <input
                  type="text"
                  maxLength={8}
                  value={totpCodeInput}
                  onChange={(e) => setTotpCodeInput(e.target.value)}
                  placeholder="z.B. 123456"
                  autoFocus
                  className="w-full px-3.5 py-3 rounded-lg bg-page border border-ok focus:outline-none text-base text-fg font-mono font-bold tracking-widest text-center"
                />
                {unlockError && <p className="text-xs text-no mt-1.5">{unlockError}</p>}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLoginStep('password');
                    setUnlockError(null);
                  }}
                  className="px-3.5 py-2.5 rounded-lg bg-raised hover:bg-raised text-fg text-xs font-semibold cursor-pointer flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Zurück</span>
                </button>
                <button
                  type="submit"
                  disabled={unlockLoading || !totpCodeInput.trim()}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{unlockLoading ? 'Prüfe...' : 'Admin-Bereich entsperren'}</span>
                </button>
              </div>

              <div className="pt-2 text-center border-t border-line">
                <button
                  type="button"
                  onClick={() => {
                    setLoginStep('emergency_backup');
                    setUnlockError(null);
                    setEmergencyCodeInput('');
                  }}
                  className="text-xs text-warn hover:text-warn hover:underline cursor-pointer flex items-center justify-center gap-1.5 w-full py-1"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Kein Zugriff auf das Handy? Mit Notfall-Ersatzcode entsperren</span>
                </button>
              </div>
            </form>
          </>
        )}

        {/* Notfall-Fallback mit Ersatzcode */}
        {loginStep === 'emergency_backup' && (
          <>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-lg bg-warn/15 border border-warn flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-warn" />
              </div>
              <div>
                <h2 className="font-bold text-fg text-lg">Notfall-Entsperrung</h2>
                <p className="text-xs text-muted">Mit einem deiner 10 Offline-Ersatzcodes</p>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-warn/10 border border-warn text-xs text-warn leading-relaxed flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-warn shrink-0 mt-0.5" />
              <span>
                Verwende diese Option, wenn du dein <strong>Admin-Passwort vergessen</strong> hast
                oder <strong>keinen Zugriff auf deine Authenticator-App</strong> hast. Jeder
                Ersatzcode kann genau einmal verwendet werden und wird danach entwertet.
              </span>
            </div>

            <form onSubmit={handleEmergencyBackupSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-fg mb-1.5">
                  Notfall-Ersatzcode eingeben
                </label>
                <input
                  type="text"
                  value={emergencyCodeInput}
                  onChange={(e) => setEmergencyCodeInput(e.target.value)}
                  placeholder="z.B. K7M4-9XP2"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-lg bg-page border border-control focus:border-fg focus:outline-none text-sm text-fg font-mono tracking-wider text-center"
                />
                {unlockError && <p className="text-xs text-no mt-1.5">{unlockError}</p>}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLoginStep('password');
                    setUnlockError(null);
                  }}
                  className="flex-1 py-2.5 px-3 rounded-lg bg-raised hover:bg-raised text-fg text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Zurück</span>
                </button>
                <button
                  type="submit"
                  disabled={unlockLoading || !emergencyCodeInput.trim()}
                  className="flex-[2] flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{unlockLoading ? 'Prüfe...' : 'Mit Notfallcode entsperren'}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-20">
      {/* Druckbereich: Entweder Stellplatz-QR-Etiketten zum Ausschneiden ODER Kellertür-QR-Code */}
      {printMode === 'shelf_labels' && spotsToPrint.length > 0 ? (
        <div className="hidden print-only p-1 text-black bg-white">
          <div className="mb-2 pb-1 border-b border-control flex items-center justify-between text-xs">
            <span className="font-bold">
              {settings.clubName} – Stellplatz-QR-Codes zum Ausschneiden ({spotsToPrint.length}{' '}
              Stück)
            </span>
            <span>Regale: GER • TMR • TSR • MR (Ebenen 0–3)</span>
          </div>
          <div
            className={`grid gap-1.5 ${
              printLabelSize === 'compact_4col' ? 'grid-cols-4' : 'grid-cols-3'
            }`}
          >
            {spotsToPrint.map((spot) => {
              const qrPayload = buildLocationQrPayload(settings, spot.code, printQrMode);
              return (
                <div
                  key={spot.code}
                  className="print-label-card border border-dashed border-control rounded p-1.5 flex items-center gap-2 bg-white text-black"
                >
                  <div className="shrink-0 bg-white">
                    <QRCodeSVG
                      value={qrPayload}
                      size={
                        printLabelSize === 'compact_4col'
                          ? 44
                          : printLabelSize === 'standard_3col'
                            ? 52
                            : 64
                      }
                      level="M"
                    />
                  </div>
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="font-mono font-extrabold text-xs sm:text-sm text-black tracking-tight">
                      {spot.code}
                    </div>
                    <div className="text-[10px] font-bold text-black truncate mt-0.5">
                      {spot.shelfName}
                    </div>
                    <div className="text-[9px] font-semibold text-slate-800 mt-0.5">
                      {spot.levelAndSpotText}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="hidden print-only p-8 text-center space-y-6">
          <h1 className="text-3xl font-bold">{settings.clubName} – Digitale Kellerliste</h1>
          <p className="text-lg">
            Bitte jede <strong>Entnahme</strong>, <strong>Rückgabe</strong> und{' '}
            <strong>Befüllung</strong> kurz per Smartphone eintragen!
          </p>
          <div className="inline-block p-6 border-4 border-black rounded-lg">
            <QRCodeSVG value={shareUrl} size={260} />
          </div>
          <p className="text-base font-medium">
            Kamera öffnen & QR-Code scannen – kein Login oder Passwort für Buchungen nötig!
          </p>
        </div>
      )}

      {statusMessage && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-accent-500/20 border border-ok text-ok no-print">
          <CheckCircle2 className="w-5 h-5 text-ok shrink-0" />
          <span className="text-sm font-medium">{statusMessage}</span>
        </div>
      )}

      {/* Admin Sub-Navigation */}
      <div className="bg-panel border border-line rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 no-print">
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => {
              setCounts(buildInitialCountState(items));
              setAdminSubTab('inventory');
            }}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
              adminSubTab === 'inventory'
                ? 'bg-accent-500 text-on-accent'
                : 'text-fg hover:bg-raised'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>1. Erstinventur / Zählung</span>
          </button>

          <button
            onClick={() => setAdminSubTab('items')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
              adminSubTab === 'items'
                ? 'bg-accent-500 text-on-accent font-bold'
                : 'text-fg hover:bg-raised'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>2. Artikel & Profile</span>
          </button>

          <button
            onClick={() => setAdminSubTab('locations')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
              adminSubTab === 'locations'
                ? 'bg-accent-500 text-on-accent font-bold'
                : 'text-fg hover:bg-raised'
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>3. Stellplätze & QR</span>
          </button>

          <button
            onClick={() => setAdminSubTab('users')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
              adminSubTab === 'users'
                ? 'bg-accent-500 text-on-accent font-bold'
                : 'text-fg hover:bg-raised'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>4. Konten & Zugänge</span>
          </button>

          <button
            onClick={() => setAdminSubTab('permissions')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
              adminSubTab === 'permissions'
                ? 'bg-accent-500 text-on-accent font-bold'
                : 'text-fg hover:bg-raised'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>5. Rechte & Admin-Button</span>
          </button>

          <button
            onClick={() => setAdminSubTab('settings')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
              adminSubTab === 'settings'
                ? 'bg-accent-500 text-on-accent font-bold'
                : 'text-fg hover:bg-raised'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>6. Sicherheit & 2FA</span>
          </button>

          <button
            onClick={() => setAdminSubTab('csv')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
              adminSubTab === 'csv'
                ? 'bg-accent-500 text-on-accent font-bold'
                : 'text-fg hover:bg-raised'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>7. Export & Backup</span>
          </button>

          <button
            onClick={() => setAdminSubTab('maintenance')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
              adminSubTab === 'maintenance'
                ? 'bg-accent-500 text-on-accent font-bold'
                : 'text-fg hover:bg-raised'
            }`}
          >
            <Wrench className="w-4 h-4" />
            <span>8. Wartung</span>
          </button>
        </div>

        <button
          onClick={onLock}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-raised hover:bg-raised text-xs text-fg cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Sperren</span>
        </button>
      </div>

      {/* SUB-TAB 8: WARTUNGSMODUS (wie in SiP) */}
      {adminSubTab === 'maintenance' && (
        <div className="no-print">
          <MaintenanceAdminPanel />
        </div>
      )}

      {/* SUB-TAB 1: ERSTINVENTUR & SCHNELLZÄHLUNG */}
      {adminSubTab === 'inventory' && <AdminInventoryTab s={s} />}

      {/* SUB-TAB 2: ARTIKEL & KATEGORIEN VERWALTEN */}
      {adminSubTab === 'items' && <AdminItemsTab s={s} />}

      {/* SUB-TAB 3: STELLPLÄTZE & QR-CODES (GER, TMR, TSR, MR) */}
      {adminSubTab === 'locations' && <AdminLocationsTab s={s} />}

      {/* SUB-TAB 4: CSV / EXCEL IMPORT & EXPORT */}
      {adminSubTab === 'csv' && <AdminCsvTab s={s} />}

      {/* SUB-TAB 4: PERSONEN, DATENBANK, QR-CODE & EINSTELLUNGEN */}
      {/* SUB-TAB 4: BENUTZER & KONTEN */}
      {adminSubTab === 'users' && <AdminUsersTab s={s} />}

      {/* SUB-TAB 5: RECHTEVERWALTUNG & ADMIN-BUTTON FREISCHALTUNG (SiP-STIL) */}
      {adminSubTab === 'permissions' && <AdminPermissionsTab s={s} />}

      {/* SUB-TAB 6: SICHERHEIT, DATENBANK & 2FA */}
      {adminSubTab === 'settings' && <AdminSecurityTab s={s} />}

      {/* Scanner/Auswahl-Modal für das Artikelformular im Admin-Bereich */}
      <QrScannerModal
        isOpen={formScannerMode !== null}
        onClose={() => setFormScannerMode(null)}
        items={items}
        initialMode={formScannerMode || 'camera'}
        title="Stellplatz für Artikel wählen"
        subtitle="Scanne den QR-Code am Regal oder wähle Regal (GER, TMR, TSR, MR), Ebene (0–3) & Platz (1–20)."
        currentLocationText={itemForm.location}
        onSelectLocation={(spot) => {
          setItemForm((prev) => ({ ...prev, location: spot.fullDisplayLabel }));
          setFormScannerMode(null);
        }}
        onClearLocation={() => {
          setItemForm((prev) => ({ ...prev, location: '' }));
          setFormScannerMode(null);
        }}
      />

      {/* Schnell-Zuweisung eines Stellplatzes direkt aus der Admin-Artikelliste */}
      <QrScannerModal
        isOpen={Boolean(adminQuickSpotItem)}
        onClose={() => setAdminQuickSpotItem(null)}
        items={items}
        title={
          adminQuickSpotItem ? `Stellplatz für „${adminQuickSpotItem.name}“` : 'Stellplatz zuweisen'
        }
        subtitle="Scanne den QR-Code am Regal oder wähle Regal (GER, TMR, TSR, MR), Ebene (0–3) & Platz (1–20)."
        currentLocationText={adminQuickSpotItem?.location}
        onSelectLocation={(spot) => {
          if (adminQuickSpotItem) {
            if (onUpdateItemLocation) {
              onUpdateItemLocation(adminQuickSpotItem.id, spot.fullDisplayLabel);
            } else {
              onUpsertItem({
                ...adminQuickSpotItem,
                location: spot.fullDisplayLabel,
                updatedAt: new Date().toISOString(),
              });
            }
            showBanner(
              `Stellplatz „${spot.fullDisplayLabel}“ wurde „${adminQuickSpotItem.name}“ zugewiesen.`,
            );
          }
          setAdminQuickSpotItem(null);
        }}
        onClearLocation={() => {
          if (adminQuickSpotItem) {
            if (onUpdateItemLocation) {
              onUpdateItemLocation(adminQuickSpotItem.id, undefined);
            } else {
              onUpsertItem({
                ...adminQuickSpotItem,
                location: undefined,
                updatedAt: new Date().toISOString(),
              });
            }
          }
          setAdminQuickSpotItem(null);
        }}
      />

      {/* Scanner im Reiter "3. Stellplätze & QR-Codes" zum Öffnen eines Stellplatzes */}
      <QrScannerModal
        isOpen={adminSpotScannerOpen}
        onClose={() => setAdminSpotScannerOpen(false)}
        items={items}
        title="Stellplatz-QR scannen oder wählen"
        subtitle="Scanne ein Etikett, um diesem Stellplatz anschließend per Klick Artikel zuzuweisen."
        onSelectLocation={(spot) => {
          setAdminSpotScannerOpen(false);
          setAdminSelectedSpot(spot);
        }}
      />

      {/* Stellplatz-Zuweisungs-Modal im Reiter "3. Stellplätze & QR-Codes" */}
      <LocationAssignmentModal
        spot={adminSelectedSpot}
        items={items}
        onClose={() => setAdminSelectedSpot(null)}
        onAssignItemToSpot={(itemId, spot) => {
          if (onUpdateItemLocation) {
            onUpdateItemLocation(itemId, spot ? spot.fullDisplayLabel : undefined);
          } else {
            const target = items.find((i) => i.id === itemId);
            if (target) {
              onUpsertItem({
                ...target,
                location: spot ? spot.fullDisplayLabel : undefined,
                updatedAt: new Date().toISOString(),
              });
            }
          }
        }}
        onSwitchSpotRequest={() => {
          setAdminSelectedSpot(null);
          setAdminSpotScannerOpen(true);
        }}
        onManageSubItems={(parentItem) => {
          setAdminSelectedSpot(null);
          setAdminSubItemsParent(parentItem);
        }}
      />

      {/* Unterartikel / Kisten-Inhalt verwalten Modal im Admin-Bereich */}
      <SubItemsModal
        parentItem={
          adminSubItemsParent
            ? items.find((i) => i.id === adminSubItemsParent.id) || adminSubItemsParent
            : null
        }
        items={items}
        onClose={() => setAdminSubItemsParent(null)}
        onAddSubItems={(parentItem, newSubs) => {
          if (onAddSubItems) {
            onAddSubItems(parentItem, newSubs);
          } else {
            newSubs.forEach((s) => onUpsertItem(s));
          }
          showBanner(
            `${newSubs.length} Unterartikel in „${parentItem.name}“ angelegt (gleicher Stellplatz).`,
          );
        }}
        onAssignExistingItemToParent={(itemId, parentItem) => {
          if (onAssignItemToParent) {
            onAssignItemToParent(itemId, parentItem);
          } else {
            const target = items.find((i) => i.id === itemId);
            if (target) {
              onUpsertItem({
                ...target,
                parentItemId: parentItem ? parentItem.id : undefined,
                location: parentItem ? parentItem.location || target.location : target.location,
                updatedAt: new Date().toISOString(),
              });
            }
          }
        }}
        onDeleteSubItem={onDeleteItem}
        onChangeParentLocationRequest={(parentItem) => {
          setAdminSubItemsParent(null);
          setAdminQuickSpotItem(parentItem);
        }}
        onCloneParentItem={(parentItem) => {
          setAdminSubItemsParent(null);
          setCloningItem(parentItem);
        }}
      />

      {/* Bestätigungsfenster zum Klonen eines Artikels inkl. Unterartikeln */}
      {cloningItem && (
        <CloneItemModal
          sourceItem={cloningItem}
          items={items}
          categories={activeCategories}
          onClose={() => setCloningItem(null)}
          onConfirmClone={handleConfirmClone}
          onOpenLocationScanner={(currentLoc, applyLoc) => {
            // Scanner für Stellplatz-Auswahl öffnen
            setAdminSelectedSpot(null);
            setAdminQuickSpotItem({
              id: 'temp-clone-target',
              name: cloningItem.name,
              category: cloningItem.category,
              unit: cloningItem.unit,
              allowFractions: false,
              isReturnable: false,
              quantity: 0,
              minStock: 0,
              location: currentLoc,
              aliases: [],
              updatedAt: new Date().toISOString(),
            });
          }}
        />
      )}
    </div>
  );
};
