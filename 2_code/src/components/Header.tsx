import React, { useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  Package,
  ClipboardList,
  ClipboardCheck,
  ClipboardPen,
  ShoppingCart,
  ShieldCheck,
  WifiOff,
  RefreshCw,
  CircleCheck,
  Cloud,
  CloudOff,
  CloudUpload,
  AlertTriangle,
  Smartphone,
  LogOut,
  Moon,
  Sun,
  KeyRound,
} from 'lucide-react';
import logo from '../assets/logo.svg';
import { isAppleApp } from '../utils/apple';
import { useTheme } from '../utils/theme';
import { MemberPermissions } from '../types';
import { AppleSettingsButton } from './AppleSettingsButton';
import { APK_DOWNLOAD_URL, APK_FILE_NAME } from '../utils/pocketbaseSync';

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
  const isInsideNativeApk = Capacitor.isNativePlatform();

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

  /** Muss man lesen können, steht deshalb als eigene Zeile da und nicht nur als Symbol */
  const syncWarning =
    !isOnline || !hasCloudConfig || isSyncing
      ? null
      : rejectedCount > 0
        ? `${rejectedCount} abgelehnt, siehe Logbuch`
        : syncProblem
          ? `Nicht synchronisiert: ${syncProblem}`
          : null;
  const pendingText = unsyncedCount > 0 ? `${unsyncedCount} ausstehend` : '';
  const [statusText, StatusIcon, statusColor] = !isOnline
    ? ([pendingText ? `offline, ${pendingText}` : 'offline', CloudOff, 'text-warn'] as const)
    : !hasCloudConfig
      ? (['nur auf diesem Gerät', Smartphone, 'text-muted'] as const)
      : isSyncing
        ? (['synchronisiere …', RefreshCw, 'text-muted'] as const)
        : syncWarning
          ? ([syncWarning, AlertTriangle, 'text-no'] as const)
          : pendingText
            ? ([pendingText, CloudUpload, 'text-warn'] as const)
            : (['synchronisiert', CircleCheck, 'text-ok'] as const);

  // Die Höhe der Kopfzeile brauchen Bereiche, die darunter stehen bleiben (Buchung abschließen)
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const observer = new ResizeObserver(() =>
      document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`),
    );
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  const iconButton =
    'flex min-h-11 min-w-10 sm:min-w-11 items-center justify-center rounded-lg border border-transparent text-muted transition-colors hover:bg-raised hover:text-fg cursor-pointer';

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-30 border-b border-line bg-panel pt-[env(safe-area-inset-top)] no-print"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-1">
          <img src={logo} alt="" className="h-9 w-9 shrink-0 object-contain" />
          <div className="relative ml-1.5 flex min-w-0 flex-1 flex-col">
            {/* Am Handy fehlt der Platz für einen eigenen Knopf: Tippen auf Name und Symbol gleicht ab */}
            {isOnline && hasCloudConfig && (
              <button
                type="button"
                onClick={onManualSync}
                disabled={isSyncing}
                title="Jetzt synchronisieren"
                aria-label="Jetzt synchronisieren"
                className="absolute -inset-1 rounded-lg cursor-pointer sm:hidden"
              />
            )}
            <span className="truncate text-base font-semibold leading-tight sm:text-[17px]">
              Inventurprogramm
            </span>
            <span className="flex items-center gap-1.5 text-[13px] text-muted">
              <span className="truncate">{currentUserName}</span>
              <span
                role="img"
                aria-label={statusText}
                title={statusText}
                className={`flex shrink-0 items-center gap-0.5 ${statusColor}`}
              >
                <StatusIcon
                  className={`h-4 w-4 ${StatusIcon === RefreshCw ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {unsyncedCount > 0 && !isSyncing && (
                  <span className="text-xs font-semibold">{unsyncedCount}</span>
                )}
              </span>
            </span>
          </div>

          {!isInsideNativeApk && userPermissions?.canDownloadApp && (
            <a
              href={APK_DOWNLOAD_URL}
              download={APK_FILE_NAME}
              className={`${iconButton} max-sm:hidden`}
              title="Android-App (.apk) direkt herunterladen und installieren"
              aria-label="Android-App herunterladen"
            >
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </a>
          )}

          {!isOnline ? (
            <span
              className={`${iconButton} text-warn hover:text-warn max-sm:hidden`}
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
              className={`${iconButton} max-sm:hidden`}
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

          {isAppleApp() && <AppleSettingsButton className={iconButton} />}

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

        {syncWarning && (
          <p role="status" className="text-[13px] text-no wrap-anywhere">
            {syncWarning}
          </p>
        )}

        {tabs.length > 0 && (
          <nav
            aria-label="Bereiche"
            className={`flex max-w-full overflow-x-auto rounded-lg border border-line bg-page p-1 sm:gap-1 ${
              // Sechs Bereiche (Admins) passen am Handy nur enger nebeneinander
              tabs.length > 5 ? 'gap-0.5' : 'gap-1'
            }`}
          >
            {tabs.map((tab) => {
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-lg py-1 font-semibold transition-colors cursor-pointer sm:flex-row sm:gap-2 sm:px-3 sm:text-sm ${
                    tabs.length > 5 ? 'px-1 text-[11px]' : 'px-1.5 text-xs'
                  } ${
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
