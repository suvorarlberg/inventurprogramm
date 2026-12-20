import React from 'react';
import {
  Package,
  ClipboardList,
  ClipboardCheck,
  ClipboardPen,
  ShoppingCart,
  ShieldCheck,
  WifiOff,
  RefreshCw,
  Cloud,
  AlertTriangle,
  Smartphone,
  LogOut,
  Moon,
  Sun,
  KeyRound,
} from 'lucide-react';
import suLogo from '../assets/su-logo.png';
import { useTheme } from '../utils/theme';
import { MemberPermissions } from '../types';
import { APK_DOWNLOAD_URL } from '../utils/pocketbaseSync';

export type ActiveTab = 'booking' | 'inventory' | 'kellerliste' | 'history' | 'shopping' | 'admin';

interface HeaderProps {
  clubName: string;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  lowStockCount: number;
  openLoansCount: number;
  projectListsCount: number;
  currentUserName: string;
  isCurrentUserAdmin?: boolean;
  onChangePassword?: () => void;
  userPermissions?: MemberPermissions;
  onLogout: () => void;
  isOnline: boolean;
  hasCloudConfig: boolean;
  unsyncedCount: number;
  /** Buchungen, die der Server abgelehnt hat */
  rejectedCount?: number;
  /** Warum der letzte Abgleich gescheitert ist */
  syncProblem?: string | null;
  isSyncing: boolean;
  onManualSync: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  clubName: _clubName,
  activeTab,
  setActiveTab,
  lowStockCount,
  openLoansCount,
  projectListsCount,
  currentUserName,
  isCurrentUserAdmin,
  onChangePassword,
  userPermissions,
  onLogout,
  isOnline,
  hasCloudConfig,
  unsyncedCount,
  rejectedCount = 0,
  syncProblem = null,
  isSyncing,
  onManualSync,
}) => {
  const isInsideNativeApk =
    window.location.protocol === 'capacitor:' || window.location.hostname === 'localhost';

  const showBookingTab =
    !userPermissions ||
    userPermissions.canViewInventory ||
    userPermissions.canBook ||
    userPermissions.canRestock;
  const showKellerlisteTab = !userPermissions || userPermissions.canViewKellerlisten;
  const showHistoryTab = !userPermissions || userPermissions.canViewHistory;
  const showShoppingTab =
    !userPermissions || userPermissions.canViewShoppingList || userPermissions.canRestock;

  // Inventur: eigener Bereich, sichtbar mit dem Recht „Inventur“. Admin-Bereich nur für Admins.
  const showInventoryTab = isCurrentUserAdmin || Boolean(userPermissions?.canDoInitialInventory);
  const showAdminTab = isCurrentUserAdmin;

  const [theme, toggleTheme] = useTheme();

  const tabs: { id: ActiveTab; label: string; icon: React.ReactNode; badge?: React.ReactNode }[] =
    [];
  if (showBookingTab) {
    tabs.push({
      id: 'booking',
      label:
        userPermissions && !userPermissions.canBook && !userPermissions.canRestock
          ? 'Bestand'
          : 'Buchen',
      icon: <Package className="h-4 w-4" aria-hidden="true" />,
    });
  }
  if (showInventoryTab) {
    tabs.push({
      id: 'inventory',
      label: 'Inventur',
      icon: <ClipboardCheck className="h-4 w-4" aria-hidden="true" />,
    });
  }
  if (showKellerlisteTab) {
    tabs.push({
      id: 'kellerliste',
      label: 'Kellerliste',
      icon: <ClipboardPen className="h-4 w-4" aria-hidden="true" />,
      badge: projectListsCount > 0 ? projectListsCount : undefined,
    });
  }
  if (showHistoryTab) {
    tabs.push({
      id: 'history',
      label: 'Logbuch',
      icon: <ClipboardList className="h-4 w-4" aria-hidden="true" />,
      badge: openLoansCount > 0 ? openLoansCount : undefined,
    });
  }
  if (showShoppingTab) {
    tabs.push({
      id: 'shopping',
      label: 'Einkauf',
      icon: <ShoppingCart className="h-4 w-4" aria-hidden="true" />,
      badge:
        lowStockCount > 0 ? (
          <span className="flex items-center gap-0.5 text-warn">
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            {lowStockCount}
          </span>
        ) : undefined,
    });
  }
  if (showAdminTab) {
    tabs.push({
      id: 'admin',
      label: 'Admin',
      icon: <ShieldCheck className="h-4 w-4" aria-hidden="true" />,
    });
  }

  const statusText = !isOnline
    ? `offline${unsyncedCount > 0 ? `, ${unsyncedCount} ausstehend` : ''}`
    : !hasCloudConfig
      ? 'nur auf diesem Gerät'
      : isSyncing
        ? 'synchronisiere …'
        : rejectedCount > 0
          ? `${rejectedCount} abgelehnt, siehe Logbuch`
          : syncProblem
            ? `nicht synchronisiert: ${syncProblem}`
            : unsyncedCount > 0
              ? `${unsyncedCount} ausstehend`
              : 'synchronisiert';
  const hasSyncWarning =
    isOnline && hasCloudConfig && !isSyncing && (rejectedCount > 0 || !!syncProblem);

  const iconButton =
    'flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-transparent text-muted transition-colors hover:bg-raised hover:text-fg cursor-pointer';

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-panel no-print">
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-1">
          <img
            src={suLogo}
            alt=""
            className="h-9 w-9 shrink-0 rounded-md bg-white object-contain p-1"
          />
          <div className="ml-1.5 flex min-w-0 flex-1 flex-col">
            <span className="truncate text-base font-semibold leading-tight sm:text-[17px]">
              Inventurprogramm
            </span>
            <span
              className={`truncate text-[13px] ${hasSyncWarning ? 'text-warn' : 'text-muted'}`}
              role={hasSyncWarning ? 'status' : undefined}
            >
              {currentUserName}
              {isCurrentUserAdmin && currentUserName.toLowerCase() !== 'admin'
                ? ' (Admin)'
                : ''} · {statusText}
            </span>
          </div>

          {!isInsideNativeApk && userPermissions?.canDownloadApp && (
            <a
              href={APK_DOWNLOAD_URL}
              download="Vereinskeller.apk"
              className={`${iconButton} max-sm:hidden`}
              title="Android-App (.apk) direkt herunterladen und installieren"
              aria-label="Android-App herunterladen"
            >
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </a>
          )}

          {!isOnline ? (
            <span
              className={`${iconButton} text-warn hover:text-warn`}
              title="Offline-Modus aktiv: Alle Buchungen werden auf dem Gerät gespeichert und automatisch synchronisiert, sobald wieder Empfang besteht."
              aria-label="Offline"
            >
              <WifiOff className="h-5 w-5" aria-hidden="true" />
            </span>
          ) : hasCloudConfig ? (
            <button
              type="button"
              onClick={onManualSync}
              disabled={isSyncing}
              className={iconButton}
              title="Mit Cloud-Datenbank verbunden – Klicken zum Synchronisieren"
              aria-label="Jetzt synchronisieren"
            >
              <RefreshCw
                className={`h-5 w-5 ${isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={iconButton}
              title="Noch keine Cloud-Datenbank hinterlegt – Geräte-Sync im Admin-Bereich einrichten"
              aria-label="Cloud-Datenbank einrichten"
            >
              <Cloud className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          {onChangePassword && (
            <button
              type="button"
              onClick={onChangePassword}
              className={iconButton}
              title="Eigenes Passwort ändern"
              aria-label="Eigenes Passwort ändern"
            >
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            className={iconButton}
            title={theme === 'light' ? 'Dunkel anzeigen' : 'Hell anzeigen'}
            aria-label={theme === 'light' ? 'Dunkel anzeigen' : 'Hell anzeigen'}
          >
            {theme === 'light' ? (
              <Moon className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Sun className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onLogout}
            className={iconButton}
            title={`Als ${currentUserName} abmelden / Benutzer wechseln`}
            aria-label="Abmelden"
          >
            <LogOut className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {tabs.length > 0 && (
          <nav
            aria-label="Bereiche"
            className="flex max-w-full gap-1 overflow-x-auto rounded-lg border border-line bg-page p-1"
          >
            {tabs.map((tab) => {
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-lg px-1.5 py-1 text-xs font-semibold transition-colors cursor-pointer sm:flex-row sm:gap-2 sm:px-3 sm:text-sm ${
                    isActive
                      ? 'bg-raised text-fg ring-2 ring-inset ring-fg'
                      : 'text-muted hover:bg-raised hover:text-fg'
                  }`}
                >
                  <span className="flex items-center gap-1">
                    {tab.icon}
                    {tab.badge !== undefined && (
                      <span className="rounded-full border border-control bg-page px-1.5 text-[11px] font-bold leading-4 sm:hidden">
                        {tab.badge}
                      </span>
                    )}
                  </span>
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span className="hidden rounded-full border border-control bg-page px-1.5 py-0.5 text-xs font-bold sm:inline">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
};
