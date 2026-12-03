import React, { useState, useEffect, useMemo } from 'react';
import {
  AppSettings,
  BackupCode,
  CategoryId,
  CategoryInfo,
  InventoryItem,
  InventoryTransaction,
  MemberAccount,
  SpiceFillLevel,
  TwoFactorConfig,
  UnitProfile,
} from '../types';
import {
  CATEGORIES,
  DEFAULT_ALLOWED_MEMBERS,
  buildMemberUsername,
  generateRandomMemberPassword,
  reconcileMemberAccounts,
} from '../data/defaultData';
import { formatGermanNumber, normalizeExpiryDate, roundStock } from '../utils/units';
import { parseInventoryCsv, slugifyCategoryId } from '../utils/csvHelper';
import { buildShareableAppUrl, getPocketBaseClient } from '../utils/pocketbaseSync';
import {
  formatBackupCodesForExport,
  generateBackupCodes,
  generateTotpSecret,
  verifyTotp,
  verifyTwoFactorInput,
} from '../utils/totp';
import { StorageLocationSpot } from '../utils/storageLocations';
import { LabelSizeOption } from './ShelfQrPrintManager';

export interface AdminViewProps {
  items: InventoryItem[];
  transactions: InventoryTransaction[];
  settings: AppSettings;
  isUnlocked: boolean;
  isCurrentUserAdmin?: boolean;
  canDoInitialInventory?: boolean;
  onUnlock: () => void;
  onLock: () => void;
  initial2FAVerified?: boolean;
  onClearInitial2FAVerified?: () => void;
  onSaveInitialInventory: (
    updatedQuantities: Record<string, number>,
    note?: string,
    updatedExpiries?: Record<string, string | undefined>,
  ) => void;
  onUpsertItem: (item: InventoryItem) => void;
  onBulkUpsertItems?: (items: InventoryItem[]) => void;
  onUpdateItemLocation?: (itemId: string, location?: string) => void;
  onBulkUpdateItemLocations?: (itemIds: string[], location?: string) => void;
  onAddSubItems?: (parentItem: InventoryItem, newSubItems: InventoryItem[]) => void;
  onAssignItemToParent?: (itemId: string, parentItem: InventoryItem | null) => void;
  onBulkAssignItemsToParent?: (itemIds: string[], parentItem: InventoryItem | null) => void;
  onDeleteItem: (itemId: string) => void;
  onBulkImportItems: (
    newItems: InventoryItem[],
    newCategories: CategoryInfo[],
    summaryNote: string,
  ) => void;
  onUpdateSettings: (newSettings: AppSettings, deletedCatId?: string) => void;
  onManualSync: () => void;
  isSyncing: boolean;
}

/** Zustand und Aktionen des Admin-Bereichs. Die Ansichten bekommen alles über das Ergebnis. */
export function useAdminState(props: AdminViewProps) {
  const {
    items,
    transactions,
    settings,
    isUnlocked,
    isCurrentUserAdmin,
    canDoInitialInventory,
    onUnlock,
    onLock,
    initial2FAVerified,
    onClearInitial2FAVerified,
    onSaveInitialInventory,
    onUpsertItem,
    onBulkUpsertItems,
    onUpdateItemLocation,
    onBulkUpdateItemLocations,
    onAddSubItems,
    onAssignItemToParent,
    onBulkAssignItemsToParent,
    onDeleteItem,
    onBulkImportItems,
    onUpdateSettings,
    onManualSync,
    isSyncing,
  } = props;

  const activeCategories = settings.categories?.length ? settings.categories : CATEGORIES;
  const activeAllowedMembers = [
    ...(Array.isArray(settings.allowedMembers) && settings.allowedMembers.length > 0
      ? settings.allowedMembers
      : DEFAULT_ALLOWED_MEMBERS),
  ].sort((a, b) => a.localeCompare(b, 'de'));
  const activeMemberAccounts: MemberAccount[] = reconcileMemberAccounts(
    activeAllowedMembers,
    settings.memberAccounts,
  );

  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState(false);
  const [adminSubTab, setAdminSubTab] = useState<
    | 'inventory'
    | 'items'
    | 'categories'
    | 'locations'
    | 'users'
    | 'permissions'
    | 'settings'
    | 'csv'
    | 'maintenance'
  >('inventory');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [adminAccessQuery, setAdminAccessQuery] = useState('');
  const [memberSearchQuery, setMemberSearchQuery] = useState('');

  // State für Stellplatz-QR-Code-Druck & Scanner im Admin-Bereich
  const [printMode, setPrintMode] = useState<'door_qr' | 'shelf_labels'>('door_qr');
  const [spotsToPrint, setSpotsToPrint] = useState<StorageLocationSpot[]>([]);
  const [printLabelSize, setPrintLabelSize] = useState<LabelSizeOption>('standard_3col');
  const [printQrMode, setPrintQrMode] = useState<'url' | 'short_code'>('url');
  const [formScannerMode, setFormScannerMode] = useState<'camera' | 'picker' | null>(null);
  const [adminQuickSpotItem, setAdminQuickSpotItem] = useState<InventoryItem | null>(null);
  const [adminSelectedSpot, setAdminSelectedSpot] = useState<StorageLocationSpot | null>(null);
  const [adminSpotScannerOpen, setAdminSpotScannerOpen] = useState(false);
  const [adminSubItemsParent, setAdminSubItemsParent] = useState<InventoryItem | null>(null);
  const [cloningItem, setCloningItem] = useState<InventoryItem | null>(null);
  const [newMemberName, setNewMemberName] = useState('');
  const [memberPasswordDrafts, setMemberPasswordDrafts] = useState<Record<string, string>>({});
  const [copiedCredentials, setCopiedCredentials] = useState(false);

  // State für Erstinventur (itemId -> { main: string, sub: string, expiryDate: string })
  const [counts, setCounts] = useState<
    Record<string, { main: string; sub: string; expiryDate: string }>
  >(() => buildInitialCountState(items));
  const [inventoryNote, setInventoryNote] = useState('Erstinventur / Bestandszählung');

  // State für Neue Kategorie anlegen
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryShort, setNewCategoryShort] = useState('');
  const [newCategoryReturnable, setNewCategoryReturnable] = useState(false);
  const [inlineNewCategoryMode, setInlineNewCategoryMode] = useState(false);
  const [inlineCategoryName, setInlineCategoryName] = useState('');

  // State für Artikel anlegen / bearbeiten (merkt sich zuletzt gewählte Einheit, Kiste, MHD & Kategorie)
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  // Das Artikel-Formular öffnet sich als Fenster, erst auf Klick
  const [itemFormOpen, setItemFormOpen] = useState(false);
  const [adminItemFilter, setAdminItemFilter] = useState<'all' | 'expired' | 'warning'>('all');
  const [adminItemSearch, setAdminItemSearch] = useState('');
  const [itemForm, setItemForm] = useState<{
    name: string;
    category: CategoryId;
    unitProfile: UnitProfile;
    openPackLevel: SpiceFillLevel;
    unit: string;
    subUnit: string;
    subUnitsPerUnit: string;
    allowFractions: boolean;
    isReturnable: boolean;
    quantity: string;
    minStock: string;
    targetStock: string;
    location: string;
    parentItemId: string;
    expiryDate: string;
    aliases: string;
  }>(() => {
    const fallback = {
      name: '',
      category: activeCategories[0]?.id || 'drinks_food',
      unitProfile: (activeCategories[0]?.defaultUnitProfile || 'beverage') as UnitProfile,
      openPackLevel: 'full' as SpiceFillLevel,
      unit: 'Kiste',
      subUnit: 'Flasche',
      subUnitsPerUnit: '20',
      allowFractions: true,
      isReturnable: false,
      quantity: '0',
      minStock: '2',
      targetStock: '5',
      location: '',
      parentItemId: '',
      expiryDate: '',
      aliases: '',
    };
    try {
      const savedDefaults = localStorage.getItem('vk_last_item_form_defaults_v1');
      if (savedDefaults) {
        const parsed = JSON.parse(savedDefaults);
        return {
          ...fallback,
          category: parsed.category || fallback.category,
          unitProfile: (parsed.unitProfile || fallback.unitProfile) as UnitProfile,
          openPackLevel: (parsed.openPackLevel || 'full') as SpiceFillLevel,
          unit: parsed.unit ?? fallback.unit,
          subUnit: parsed.subUnit ?? '',
          subUnitsPerUnit: parsed.subUnitsPerUnit ?? '',
          allowFractions:
            typeof parsed.allowFractions === 'boolean'
              ? parsed.allowFractions
              : fallback.allowFractions,
          isReturnable:
            typeof parsed.isReturnable === 'boolean' ? parsed.isReturnable : fallback.isReturnable,
          location: parsed.location ?? '',
          parentItemId: parsed.parentItemId ?? '',
          expiryDate: parsed.expiryDate ?? '',
        };
      }
    } catch {
      // Fallback nutzen
    }
    return fallback;
  });

  // State für Einstellungen
  const [settingsForm, setSettingsForm] = useState<AppSettings>(settings);
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Stufen für Admin-Login:
  // 'password': Schritt 1 - Passwort eingeben
  // 'totp': Schritt 2 - 6-stelliger Handycode aus der Authenticator-App (nach korrektem Passwort)
  // 'emergency_backup': Notfall-Fallback - Wenn Passwort vergessen ODER kein Zugriff auf Handycode
  const [loginStep, setLoginStep] = useState<'password' | 'totp' | 'emergency_backup'>('password');
  const [totpCodeInput, setTotpCodeInput] = useState('');
  const [emergencyCodeInput, setEmergencyCodeInput] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockLoading, setUnlockLoading] = useState(false);

  // 2FA Setup State (TOTP + 10 Ersatzcodes)
  const [totpSetupActive, setTotpSetupActive] = useState(false);
  const [draftSecret, setDraftSecret] = useState('');
  const [draftBackupCodes, setDraftBackupCodes] = useState<BackupCode[]>([]);
  const [setupCodeInput, setSetupCodeInput] = useState('');
  const [setupError, setSetupError] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedDraftBackupCodes, setCopiedDraftBackupCodes] = useState(false);

  // Passwort-Änderung mit 2FA
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [changePassword2FACode, setChangePassword2FACode] = useState('');
  const [changePasswordError, setChangePasswordError] = useState<string | null>(null);
  const [changePasswordLoading, setChangePasswordLoading] = useState(false);

  // Passwort-Änderung ohne 2FA
  const [directOldPassword, setDirectOldPassword] = useState('');
  const [directNewPassword, setDirectNewPassword] = useState('');
  const [directConfirmPassword, setDirectConfirmPassword] = useState('');
  const [directPasswordError, setDirectPasswordError] = useState<string | null>(null);

  // Ersatzcodes anzeigen & verwalten
  const [showBackupCodesManager, setShowBackupCodesManager] = useState(false);
  const [backupCodesAuthInput, setBackupCodesAuthInput] = useState('');
  const [backupCodesUnlocked, setBackupCodesUnlocked] = useState(false);
  const [backupCodesError, setBackupCodesError] = useState<string | null>(null);
  const [copiedActiveBackupCodes, setCopiedActiveBackupCodes] = useState(false);

  // 2FA Deaktivieren
  const [showDisable2FA, setShowDisable2FA] = useState(false);
  const [disable2FACode, setDisable2FACode] = useState('');
  const [disable2FAError, setDisable2FAError] = useState<string | null>(null);
  const [disable2FALoading, setDisable2FALoading] = useState(false);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  useEffect(() => {
    if (initial2FAVerified) {
      setAdminSubTab('settings');
      onClearInitial2FAVerified?.();
    }
  }, [initial2FAVerified]);

  useEffect(() => {
    if (!isUnlocked) {
      setItemFormOpen(false);
      setLoginStep('password');
      setTotpCodeInput('');
      setEmergencyCodeInput('');
      setUnlockError(null);
    }
  }, [isUnlocked]);

  function handleAddAllowedMember(e: React.FormEvent) {
    e.preventDefault();
    const rawEntries = newMemberName
      .split(/[\n,;]+/)
      .map((s) => s.trim().replace(/\s+/g, ' '))
      .filter(Boolean);
    if (rawEntries.length === 0) return;

    const nextList = [...activeAllowedMembers];
    const nextAccounts = [...activeMemberAccounts];
    let addedCount = 0;

    for (const candidate of rawEntries) {
      const exists = nextList.some((m) => m.trim().toLowerCase() === candidate.toLowerCase());
      if (!exists) {
        nextList.push(candidate);
        nextAccounts.push({
          name: candidate,
          username: buildMemberUsername(candidate),
          password: generateRandomMemberPassword(),
        });
        addedCount++;
      }
    }

    if (addedCount > 0) {
      nextList.sort((a, b) => a.localeCompare(b, 'de'));
      nextAccounts.sort((a, b) => a.name.localeCompare(b.name, 'de'));
      const nextSettings: AppSettings = {
        ...settings,
        allowedMembers: nextList,
        memberAccounts: nextAccounts,
      };
      setSettingsForm(nextSettings);
      onUpdateSettings(nextSettings);
      showBanner(
        addedCount === 1
          ? `Person „${rawEntries[0]}“ (${buildMemberUsername(rawEntries[0])}) wurde mit zufälligem Passwort angelegt.`
          : `${addedCount} Personen wurden mit Zugangsdaten angelegt.`,
      );
    }
    setNewMemberName('');
  }

  function handleRemoveAllowedMember(memberToRemove: string) {
    const nextList = activeAllowedMembers.filter((m) => m !== memberToRemove);
    const nextAccounts = activeMemberAccounts.filter(
      (acc) => acc.name.toLowerCase() !== memberToRemove.toLowerCase(),
    );
    const nextSettings: AppSettings = {
      ...settings,
      allowedMembers: nextList,
      memberAccounts: nextAccounts,
    };
    setSettingsForm(nextSettings);
    onUpdateSettings(nextSettings);
    showBanner(`Person „${memberToRemove}“ wurde aus der Namensliste entfernt.`);
  }

  function handleSaveMemberPassword(memberName: string, newPasswordRaw: string) {
    const cleanPass = newPasswordRaw.trim();
    if (!cleanPass) return;

    const nextAccounts = activeMemberAccounts.map((acc) =>
      acc.name.toLowerCase() === memberName.toLowerCase() ? { ...acc, password: cleanPass } : acc,
    );
    const nextSettings: AppSettings = {
      ...settings,
      allowedMembers: activeAllowedMembers,
      memberAccounts: nextAccounts,
    };
    setSettingsForm(nextSettings);
    onUpdateSettings(nextSettings);
    setMemberPasswordDrafts((prev) => {
      const copy = { ...prev };
      delete copy[memberName];
      return copy;
    });
    showBanner(`Passwort für „${memberName}“ wurde gespeichert!`);
  }

  // Automatische Erkennung, falls der Nutzer über PocketBase Auth eingeloggt wurde
  useEffect(() => {
    const client = getPocketBaseClient(settings);
    if (!client || !settings.adminEmail) return;

    const unsubscribe = client.authStore.onChange((token, record) => {
      const recordEmail = typeof record?.email === 'string' ? record.email : '';
      if (token && recordEmail.toLowerCase() === settings.adminEmail?.trim().toLowerCase()) {
        const params = new URLSearchParams(window.location.search);
        if (params.get('2fa') === 'verify' || window.location.hash.includes('access_token')) {
          setAdminSubTab('settings');
          if (!isUnlocked) {
            onUnlock();
          }
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, [settings, isUnlocked]);

  async function handleTotpStepSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!settings.twoFactor?.enabled || !totpCodeInput.trim()) return;

    setUnlockLoading(true);
    setUnlockError(null);
    try {
      const ok = await verifyTotp(settings.twoFactor.secret, totpCodeInput.trim());
      if (ok) {
        setPasswordInput('');
        setTotpCodeInput('');
        setLoginStep('password');
        setCounts(buildInitialCountState(items));
        showBanner('Erfolgreich mit Passwort & 2FA-Handycode entsperrt!');
        onUnlock();
      } else {
        setUnlockError(
          'Falscher oder abgelaufener Handycode. Bitte prüfe den aktuellen 6-stelligen Code in deiner Authenticator-App.',
        );
      }
    } catch {
      setUnlockError('Fehler bei der Überprüfung des Handycodes.');
    } finally {
      setUnlockLoading(false);
    }
  }

  async function handleEmergencyBackupSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!settings.twoFactor?.enabled || !emergencyCodeInput.trim()) return;

    setUnlockLoading(true);
    setUnlockError(null);
    try {
      const res = await verifyTwoFactorInput(settings.twoFactor, emergencyCodeInput.trim());
      if (res.valid) {
        if (res.isBackupCode && res.updatedBackupCodes) {
          const updated: AppSettings = {
            ...settingsForm,
            twoFactor: {
              ...settings.twoFactor,
              backupCodes: res.updatedBackupCodes,
            },
          };
          setSettingsForm(updated);
          onUpdateSettings(updated);
          showBanner(
            `Admin-Bereich mit Notfall-Ersatzcode ${res.usedBackupCode} entsperrt! Dieser Code wurde entwertet (${res.remainingBackupCodes} von 10 Codes übrig).`,
          );
        } else {
          showBanner('Erfolgreich entsperrt!');
        }
        setPasswordInput('');
        setTotpCodeInput('');
        setEmergencyCodeInput('');
        setLoginStep('password');
        setCounts(buildInitialCountState(items));
        onUnlock();
      } else {
        setUnlockError(res.errorMessage || 'Ungültiger oder bereits verwendeter Notfallcode.');
      }
    } catch {
      setUnlockError('Fehler bei der Notfall-Verifizierung.');
    } finally {
      setUnlockLoading(false);
    }
  }

  function handleStartTotpSetup() {
    const secret = generateTotpSecret(20);
    const codes = generateBackupCodes(10);
    setDraftSecret(secret);
    setDraftBackupCodes(codes);
    setSetupCodeInput('');
    setSetupError(null);
    setCopiedSecret(false);
    setCopiedDraftBackupCodes(false);
    setTotpSetupActive(true);
  }

  async function handleConfirmTotpSetup(e: React.FormEvent) {
    e.preventDefault();
    setSetupError(null);
    if (!draftSecret || !setupCodeInput.trim()) {
      setSetupError('Bitte gib den 6-stelligen Code aus deiner Authenticator-App ein.');
      return;
    }

    try {
      const ok = await verifyTotp(draftSecret, setupCodeInput.trim());
      if (!ok) {
        setSetupError(
          'Ungültiger 6-stelliger Code. Bitte prüfe den aktuellen Code in deiner Authenticator-App.',
        );
        return;
      }

      const newTwoFactor: TwoFactorConfig = {
        enabled: true,
        secret: draftSecret,
        backupCodes: draftBackupCodes,
        createdAt: new Date().toISOString(),
      };

      const updated: AppSettings = {
        ...settingsForm,
        twoFactor: newTwoFactor,
      };

      setSettingsForm(updated);
      onUpdateSettings(updated);
      setTotpSetupActive(false);
      setSetupCodeInput('');
      showBanner(
        '2-Faktor-Authentifizierung erfolgreich aktiviert! 10 Ersatzcodes sind gesichert.',
      );
    } catch {
      setSetupError('Fehler bei der Überprüfung des Codes.');
    }
  }

  function handleDownloadBackupCodes(codes: BackupCode[]) {
    const content = formatBackupCodesForExport(codes, settings.clubName);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${settings.clubName.toLowerCase().replace(/[^a-z0-9]/g, '_')}_2fa_ersatzcodes.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleCopyBackupCodes(codes: BackupCode[], setCopied: (v: boolean) => void) {
    const content = formatBackupCodesForExport(codes, settings.clubName);
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  async function handleChangePasswordWith2FA(e: React.FormEvent) {
    e.preventDefault();
    setChangePasswordError(null);

    if (newAdminPassword.length < 4) {
      setChangePasswordError('Das neue Passwort muss mindestens 4 Zeichen lang sein.');
      return;
    }
    if (newAdminPassword !== confirmAdminPassword) {
      setChangePasswordError('Die Passwörter stimmen nicht überein.');
      return;
    }
    if (!changePassword2FACode.trim()) {
      setChangePasswordError('Bitte gib einen 6-stelligen Authenticator-Code oder Ersatzcode ein.');
      return;
    }

    setChangePasswordLoading(true);
    try {
      const res = await verifyTwoFactorInput(settings.twoFactor, changePassword2FACode.trim());
      if (!res.valid) {
        setChangePasswordError(res.errorMessage || 'Ungültiger 2FA- oder Ersatzcode.');
        return;
      }

      const nextBackupCodes =
        res.isBackupCode && res.updatedBackupCodes
          ? res.updatedBackupCodes
          : settings.twoFactor!.backupCodes;

      const updated: AppSettings = {
        ...settingsForm,
        adminPassword: newAdminPassword.trim(),
        twoFactor: {
          ...settings.twoFactor!,
          backupCodes: nextBackupCodes,
        },
      };

      setSettingsForm(updated);
      onUpdateSettings(updated);
      setShowChangePassword(false);
      setNewAdminPassword('');
      setConfirmAdminPassword('');
      setChangePassword2FACode('');

      if (res.isBackupCode) {
        showBanner(
          `Admin-Passwort geändert! Ersatzcode ${res.usedBackupCode} wurde entwertet (${res.remainingBackupCodes} von 10 Codes übrig).`,
        );
      } else {
        showBanner('Admin-Passwort erfolgreich mit 2FA aktualisiert!');
      }
    } catch {
      setChangePasswordError('Fehler bei der 2FA-Verifizierung.');
    } finally {
      setChangePasswordLoading(false);
    }
  }

  function handleChangePasswordDirect(e: React.FormEvent) {
    e.preventDefault();
    setDirectPasswordError(null);

    if (directOldPassword !== settings.adminPassword) {
      setDirectPasswordError('Das bisherige Passwort ist nicht korrekt.');
      return;
    }
    if (directNewPassword.length < 4) {
      setDirectPasswordError('Das neue Passwort muss mindestens 4 Zeichen lang sein.');
      return;
    }
    if (directNewPassword !== directConfirmPassword) {
      setDirectPasswordError('Die neuen Passwörter stimmen nicht überein.');
      return;
    }

    const updated: AppSettings = {
      ...settingsForm,
      adminPassword: directNewPassword.trim(),
    };
    setSettingsForm(updated);
    onUpdateSettings(updated);
    setDirectOldPassword('');
    setDirectNewPassword('');
    setDirectConfirmPassword('');
    showBanner(
      'Admin-Passwort erfolgreich geändert! (Tipp: Aktiviere 2FA für zusätzliche Sicherheit)',
    );
  }

  async function handleUnlockBackupCodesView(e: React.FormEvent) {
    e.preventDefault();
    setBackupCodesError(null);
    if (!backupCodesAuthInput.trim()) return;

    try {
      const res = await verifyTwoFactorInput(settings.twoFactor, backupCodesAuthInput.trim());
      if (!res.valid) {
        setBackupCodesError(res.errorMessage || 'Ungültiger 2FA-Code.');
        return;
      }

      if (res.isBackupCode && res.updatedBackupCodes) {
        const updated: AppSettings = {
          ...settingsForm,
          twoFactor: {
            ...settings.twoFactor!,
            backupCodes: res.updatedBackupCodes,
          },
        };
        setSettingsForm(updated);
        onUpdateSettings(updated);
      }

      setBackupCodesUnlocked(true);
      setBackupCodesAuthInput('');
    } catch {
      setBackupCodesError('Fehler bei der Code-Prüfung.');
    }
  }

  function handleRegenerateBackupCodes() {
    if (
      !window.confirm(
        'Möchtest du wirklich 10 neue Ersatzcodes generieren? Alle bisherigen Ersatzcodes werden dabei sofort ungültig!',
      )
    ) {
      return;
    }

    const freshCodes = generateBackupCodes(10);
    const updated: AppSettings = {
      ...settingsForm,
      twoFactor: {
        ...settings.twoFactor!,
        backupCodes: freshCodes,
      },
    };
    setSettingsForm(updated);
    onUpdateSettings(updated);
    showBanner('10 neue Ersatzcodes wurden generiert! Bitte sichere diese sofort.');
  }

  async function handleDisable2FA(e: React.FormEvent) {
    e.preventDefault();
    setDisable2FAError(null);
    if (!disable2FACode.trim()) {
      setDisable2FAError('Bitte gib einen 6-stelligen Code oder Ersatzcode ein.');
      return;
    }

    setDisable2FALoading(true);
    try {
      const res = await verifyTwoFactorInput(settings.twoFactor, disable2FACode.trim());
      if (!res.valid) {
        setDisable2FAError(res.errorMessage || 'Ungültiger Code.');
        return;
      }

      const updated: AppSettings = {
        ...settingsForm,
        twoFactor: undefined,
      };

      setSettingsForm(updated);
      onUpdateSettings(updated);
      setShowDisable2FA(false);
      setDisable2FACode('');
      setBackupCodesUnlocked(false);
      setShowBackupCodesManager(false);
      showBanner('2-Faktor-Authentifizierung wurde deaktiviert.');
    } catch {
      setDisable2FAError('Fehler beim Deaktivieren von 2FA.');
    } finally {
      setDisable2FALoading(false);
    }
  }

  function showBanner(msg: string) {
    setStatusMessage(msg);
    setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }

  function buildInitialCountState(list: InventoryItem[]) {
    const map: Record<string, { main: string; sub: string; expiryDate: string }> = {};
    for (const item of list) {
      if (item.subUnit && item.subUnitsPerUnit && item.subUnitsPerUnit > 1) {
        const totalSub = Math.round(item.quantity * item.subUnitsPerUnit);
        const fullMain = Math.trunc(totalSub / item.subUnitsPerUnit);
        const remSub = totalSub % item.subUnitsPerUnit;
        map[item.id] = {
          main: String(fullMain),
          sub: String(remSub),
          expiryDate: item.expiryDate || '',
        };
      } else {
        map[item.id] = {
          main: formatGermanNumber(item.quantity),
          sub: '0',
          expiryDate: item.expiryDate || '',
        };
      }
    }
    return map;
  }

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (passwordInput === settings.adminPassword) {
      setPasswordError(false);
      if (settings.twoFactor?.enabled) {
        setLoginStep('totp');
        setUnlockError(null);
        setTotpCodeInput('');
      } else {
        setPasswordInput('');
        setCounts(buildInitialCountState(items));
        onUnlock();
      }
    } else {
      setPasswordError(true);
    }
  }

  function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    const label = newCategoryName.trim();
    if (!label) return;

    const id = slugifyCategoryId(label);
    if (
      activeCategories.some((c) => c.id === id || c.label.toLowerCase() === label.toLowerCase())
    ) {
      showBanner(`Die Kategorie „${label}“ existiert bereits.`);
      return;
    }

    const shortLabel =
      newCategoryShort.trim() || (label.length > 18 ? label.slice(0, 16) + '…' : label);

    const newCat: CategoryInfo = {
      id,
      label,
      shortLabel,
      description: newCategoryReturnable
        ? 'Leihgeräte / Inventar mit Rückgabepflicht'
        : 'Eigene Vereins-Kategorie',
      color: 'violet',
      defaultReturnable: newCategoryReturnable,
    };

    const nextCategories = [...activeCategories, newCat];
    const nextSettings = { ...settings, categories: nextCategories };
    setSettingsForm(nextSettings);
    onUpdateSettings(nextSettings);

    setNewCategoryName('');
    setNewCategoryShort('');
    setNewCategoryReturnable(false);
    setItemForm((prev) => ({
      ...prev,
      category: newCat.id,
      isReturnable: Boolean(newCat.defaultReturnable),
    }));
    showBanner(`Neue Kategorie „${newCat.label}“ erfolgreich angelegt!`);
  }

  function handleDeleteCategory(catId: string) {
    if (activeCategories.length <= 1) {
      window.alert('Mindestens eine Kategorie muss erhalten bleiben.');
      return;
    }
    const itemsInCat = items.filter((i) => i.category === catId);
    if (itemsInCat.length > 0) {
      window.alert(
        `In dieser Kategorie befinden sich noch ${itemsInCat.length} Artikel. Bitte ordne diese Artikel zuerst einer anderen Kategorie zu oder lösche sie.`,
      );
      return;
    }
    const targetCat = activeCategories.find((c) => c.id === catId);
    if (!window.confirm(`Kategorie „${targetCat?.label || catId}“ wirklich löschen?`)) {
      return;
    }

    const nextCategories = activeCategories.filter((c) => c.id !== catId);
    const nextSettings = { ...settings, categories: nextCategories };
    setSettingsForm(nextSettings);
    onUpdateSettings(nextSettings, catId);
    showBanner(`Kategorie „${targetCat?.label || catId}“ wurde gelöscht.`);
  }

  function handleSaveInventoryCounts() {
    const updatedQuantities: Record<string, number> = {};
    const updatedExpiries: Record<string, string | undefined> = {};
    for (const item of items) {
      const entry = counts[item.id];
      if (!entry) continue;
      const mainVal = Math.max(0, parseFloat(entry.main.replace(',', '.')) || 0);
      const subVal = Math.max(0, parseFloat(entry.sub.replace(',', '.')) || 0);
      if (item.subUnit && item.subUnitsPerUnit && item.subUnitsPerUnit > 1) {
        updatedQuantities[item.id] = roundStock(mainVal + subVal / item.subUnitsPerUnit);
      } else {
        updatedQuantities[item.id] = roundStock(mainVal);
      }
      updatedExpiries[item.id] = entry.expiryDate
        ? normalizeExpiryDate(entry.expiryDate)
        : undefined;
    }
    onSaveInitialInventory(updatedQuantities, inventoryNote, updatedExpiries);
    showBanner(
      'Inventur erfolgreich abgeschlossen! Alle Bestände & Ablaufdaten wurden aktualisiert.',
    );
  }

  function openNewItemForm() {
    resetItemForm();
    setItemFormOpen(true);
  }

  function closeItemForm() {
    setItemFormOpen(false);
    resetItemForm();
  }

  function startEditItem(item: InventoryItem) {
    setItemFormOpen(true);
    setEditingItem(item);
    setInlineNewCategoryMode(false);
    setItemForm({
      name: item.name,
      category: item.category,
      unitProfile:
        item.unitProfile ||
        (item.category === 'spices_kitchen'
          ? 'spice_bulk'
          : item.subUnit
            ? 'beverage'
            : item.isReturnable
              ? 'piece'
              : 'consumable'),
      openPackLevel: item.openPackLevel || 'full',
      unit: item.unit,
      subUnit: item.subUnit || '',
      subUnitsPerUnit: item.subUnitsPerUnit ? String(item.subUnitsPerUnit) : '',
      allowFractions: item.allowFractions,
      isReturnable: item.isReturnable,
      quantity: formatGermanNumber(item.quantity),
      minStock: formatGermanNumber(item.minStock),
      targetStock: item.targetStock !== undefined ? formatGermanNumber(item.targetStock) : '',
      location: item.location || '',
      parentItemId: item.parentItemId || '',
      expiryDate: item.expiryDate || '',
      aliases: item.aliases.join(', '),
    });
    setAdminSubTab('items');
  }

  function handleConfirmClone(clonedItems: InventoryItem[]) {
    if (clonedItems.length === 0) return;
    if (onBulkUpsertItems) {
      onBulkUpsertItems(clonedItems);
    } else {
      clonedItems.forEach((item) => onUpsertItem(item));
    }
    const parent = clonedItems[0];
    const subCount = clonedItems.length - 1;
    showBanner(
      subCount > 0
        ? `„${parent.name}“ inkl. ${subCount} Unterartikeln erfolgreich geklont!`
        : `„${parent.name}“ erfolgreich als Kopie angelegt!`,
    );
    setCloningItem(null);
  }

  function resetItemForm(preservedOverrides?: {
    category?: CategoryId;
    unitProfile?: UnitProfile;
    openPackLevel?: SpiceFillLevel;
    unit?: string;
    subUnit?: string;
    subUnitsPerUnit?: string;
    allowFractions?: boolean;
    isReturnable?: boolean;
    location?: string;
    parentItemId?: string;
    expiryDate?: string;
  }) {
    setEditingItem(null);
    setInlineNewCategoryMode(false);
    setInlineCategoryName('');
    setItemForm((prev) => {
      const catId =
        preservedOverrides?.category ?? prev.category ?? (activeCategories[0]?.id || 'drinks_food');
      const catObj = activeCategories.find((c) => c.id === catId);
      const nextState = {
        name: '',
        category: catId,
        unitProfile: preservedOverrides?.unitProfile ?? (catObj?.defaultUnitProfile || 'beverage'),
        openPackLevel: preservedOverrides?.openPackLevel ?? 'full',
        unit: preservedOverrides?.unit ?? prev.unit ?? 'Stück',
        subUnit: preservedOverrides?.subUnit ?? prev.subUnit ?? '',
        subUnitsPerUnit: preservedOverrides?.subUnitsPerUnit ?? prev.subUnitsPerUnit ?? '',
        allowFractions: preservedOverrides?.allowFractions ?? prev.allowFractions,
        isReturnable: preservedOverrides?.isReturnable ?? prev.isReturnable,
        quantity: '0',
        minStock: prev.minStock || '1',
        targetStock: prev.targetStock || '4',
        location: preservedOverrides?.location ?? prev.location ?? '',
        parentItemId: preservedOverrides?.parentItemId ?? prev.parentItemId ?? '',
        expiryDate: preservedOverrides?.expiryDate ?? prev.expiryDate ?? '',
        aliases: '',
      };
      try {
        localStorage.setItem(
          'vk_last_item_form_defaults_v1',
          JSON.stringify({
            category: nextState.category,
            unitProfile: nextState.unitProfile,
            openPackLevel: nextState.openPackLevel,
            unit: nextState.unit,
            subUnit: nextState.subUnit,
            subUnitsPerUnit: nextState.subUnitsPerUnit,
            allowFractions: nextState.allowFractions,
            isReturnable: nextState.isReturnable,
            location: nextState.location,
            parentItemId: nextState.parentItemId,
            expiryDate: nextState.expiryDate,
          }),
        );
      } catch {
        // Ignorieren
      }
      return nextState;
    });
  }

  function handleSaveItemForm(e: React.FormEvent) {
    e.preventDefault();
    if (!itemForm.name.trim()) return;
    // „Speichern & nächster“ lässt das Fenster für den nächsten Artikel offen
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const keepOpen = !editingItem && submitter?.dataset.next === '1';

    let chosenCategoryId = itemForm.category;
    let chosenCategoryLabel =
      activeCategories.find((c) => c.id === chosenCategoryId)?.label || chosenCategoryId;

    // Falls direkt im Artikel-Formular eine neue Kategorie eingetippt wurde:
    if (inlineNewCategoryMode && inlineCategoryName.trim()) {
      const label = inlineCategoryName.trim();
      const newId = slugifyCategoryId(label);
      const existing = activeCategories.find(
        (c) => c.id === newId || c.label.toLowerCase() === label.toLowerCase(),
      );
      if (existing) {
        chosenCategoryId = existing.id;
        chosenCategoryLabel = existing.label;
      } else {
        const newCat: CategoryInfo = {
          id: newId,
          label,
          shortLabel: label.length > 18 ? label.slice(0, 16) + '…' : label,
          description: 'Eigene Vereins-Kategorie',
          color: 'violet',
          defaultReturnable: itemForm.isReturnable,
        };
        const nextCategories = [...activeCategories, newCat];
        const nextSettings = { ...settings, categories: nextCategories };
        setSettingsForm(nextSettings);
        onUpdateSettings(nextSettings);
        chosenCategoryId = newCat.id;
        chosenCategoryLabel = newCat.label;
      }
    }

    const factor = parseInt(itemForm.subUnitsPerUnit, 10);
    const hasSubUnit = Boolean(itemForm.subUnit.trim() && !isNaN(factor) && factor > 1);

    const newItem: InventoryItem = {
      id: editingItem ? editingItem.id : `item-${Date.now()}`,
      name: itemForm.name.trim(),
      category: chosenCategoryId,
      categoryLabel: chosenCategoryLabel,
      unitProfile: itemForm.unitProfile || 'consumable',
      openPackLevel: itemForm.unitProfile === 'spice_bulk' ? itemForm.openPackLevel : undefined,
      unit: itemForm.unit.trim() || 'Stück',
      subUnit: hasSubUnit ? itemForm.subUnit.trim() : undefined,
      subUnitsPerUnit: hasSubUnit ? factor : undefined,
      allowFractions: itemForm.allowFractions,
      isReturnable: itemForm.isReturnable,
      quantity: roundStock(Math.max(0, parseFloat(itemForm.quantity.replace(',', '.')) || 0)),
      minStock: roundStock(Math.max(0, parseFloat(itemForm.minStock.replace(',', '.')) || 0)),
      targetStock: itemForm.targetStock.trim()
        ? roundStock(Math.max(0, parseFloat(itemForm.targetStock.replace(',', '.')) || 0))
        : undefined,
      location: itemForm.location.trim() || undefined,
      parentItemId: itemForm.parentItemId || undefined,
      expiryDate: itemForm.expiryDate.trim()
        ? normalizeExpiryDate(itemForm.expiryDate.trim())
        : undefined,
      aliases: itemForm.aliases
        .split(',')
        .map((a) => a.trim().toLowerCase())
        .filter(Boolean),
      updatedAt: new Date().toISOString(),
    };

    if (newItem.aliases.length === 0) {
      newItem.aliases = [newItem.name.toLowerCase().split(' ')[0]];
    }

    onUpsertItem(newItem);
    setCounts((prev) => ({
      ...prev,
      [newItem.id]: {
        main: formatGermanNumber(newItem.quantity),
        sub: '0',
        expiryDate: newItem.expiryDate || '',
      },
    }));
    showBanner(
      editingItem
        ? `Artikel „${newItem.name}“ wurde aktualisiert.`
        : `Neuer Artikel „${newItem.name}“ wurde angelegt.`,
    );
    resetItemForm({
      category: chosenCategoryId,
      unit: newItem.unit,
      subUnit: newItem.subUnit || '',
      subUnitsPerUnit: newItem.subUnitsPerUnit ? String(newItem.subUnitsPerUnit) : '',
      allowFractions: newItem.allowFractions,
      isReturnable: newItem.isReturnable,
      location: newItem.location || '',
      parentItemId: newItem.parentItemId || '',
      expiryDate: newItem.expiryDate || '',
    });
    if (!keepOpen) setItemFormOpen(false);
  }

  function handleCsvFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      const result = parseInventoryCsv(content, items, activeCategories);
      onBulkImportItems(
        result.items,
        result.categories,
        `CSV-Import (${result.addedCount} neu, ${result.updatedCount} aktualisiert)`,
      );
      setCounts(buildInitialCountState(result.items));
      showBanner(
        `CSV-Import erfolgreich: ${result.addedCount} Artikel neu angelegt, ${result.updatedCount} aktualisiert.`,
      );
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  }

  const adminDashboardUsernames = useMemo(
    () => [...new Set(settings.adminDashboardUsernames ?? [])],
    [settings.adminDashboardUsernames],
  );

  const adminDashboardSuggestions = useMemo(() => {
    const query = adminAccessQuery.trim().toLowerCase();
    if (!query) return [];

    return activeMemberAccounts
      .filter((account) => !adminDashboardUsernames.includes(account.username))
      .filter(
        (account) =>
          account.name.toLowerCase().includes(query) ||
          account.username.toLowerCase().includes(query),
      )
      .slice(0, 6);
  }, [activeMemberAccounts, adminDashboardUsernames, adminAccessQuery]);

  function handleToggleAdminDashboardAccess(username: string, enabled: boolean) {
    let nextUsernames = adminDashboardUsernames;

    if (enabled) {
      if (nextUsernames.includes(username)) return;
      nextUsernames = [...nextUsernames, username];
    } else {
      const account = activeMemberAccounts.find((item) => item.username === username);
      const displayName = account?.name ?? username;

      if (!window.confirm(`Die Freischaltung für „${displayName}“ wirklich entfernen?`)) {
        return;
      }

      nextUsernames = nextUsernames.filter((name: string) => name !== username);
    }

    onUpdateSettings({
      ...settings,
      adminDashboardUsernames: nextUsernames,
    });
    showBanner(
      enabled
        ? `Admin-Button für „${username}“ im Header freigeschaltet!`
        : 'Freischaltung entfernt.',
    );
  }

  const filteredMemberAccounts = useMemo(() => {
    const q = memberSearchQuery.trim().toLowerCase();
    if (!q) return activeMemberAccounts;
    return activeMemberAccounts.filter(
      (acc: MemberAccount) =>
        acc.name.toLowerCase().includes(q) || acc.username.toLowerCase().includes(q),
    );
  }, [activeMemberAccounts, memberSearchQuery]);

  const shareUrl = buildShareableAppUrl(settingsForm);

  return {
    items,
    transactions,
    settings,
    isUnlocked,
    isCurrentUserAdmin,
    canDoInitialInventory,
    onUnlock,
    onLock,
    initial2FAVerified,
    onClearInitial2FAVerified,
    onSaveInitialInventory,
    onUpsertItem,
    onBulkUpsertItems,
    onUpdateItemLocation,
    onBulkUpdateItemLocations,
    onAddSubItems,
    onAssignItemToParent,
    onBulkAssignItemsToParent,
    onDeleteItem,
    onBulkImportItems,
    onUpdateSettings,
    onManualSync,
    isSyncing,
    activeCategories,
    activeAllowedMembers,
    activeMemberAccounts,
    passwordInput,
    setPasswordInput,
    passwordError,
    setPasswordError,
    adminSubTab,
    setAdminSubTab,
    statusMessage,
    setStatusMessage,
    adminAccessQuery,
    setAdminAccessQuery,
    memberSearchQuery,
    setMemberSearchQuery,
    printMode,
    setPrintMode,
    spotsToPrint,
    setSpotsToPrint,
    printLabelSize,
    setPrintLabelSize,
    printQrMode,
    setPrintQrMode,
    formScannerMode,
    setFormScannerMode,
    adminQuickSpotItem,
    setAdminQuickSpotItem,
    adminSelectedSpot,
    setAdminSelectedSpot,
    adminSpotScannerOpen,
    setAdminSpotScannerOpen,
    adminSubItemsParent,
    setAdminSubItemsParent,
    cloningItem,
    setCloningItem,
    newMemberName,
    setNewMemberName,
    memberPasswordDrafts,
    setMemberPasswordDrafts,
    copiedCredentials,
    setCopiedCredentials,
    counts,
    setCounts,
    inventoryNote,
    setInventoryNote,
    newCategoryName,
    setNewCategoryName,
    newCategoryShort,
    setNewCategoryShort,
    newCategoryReturnable,
    setNewCategoryReturnable,
    inlineNewCategoryMode,
    setInlineNewCategoryMode,
    inlineCategoryName,
    setInlineCategoryName,
    editingItem,
    itemFormOpen,
    setItemFormOpen,
    openNewItemForm,
    closeItemForm,
    setEditingItem,
    adminItemFilter,
    setAdminItemFilter,
    adminItemSearch,
    setAdminItemSearch,
    itemForm,
    setItemForm,
    settingsForm,
    setSettingsForm,
    copiedSql,
    setCopiedSql,
    copiedLink,
    setCopiedLink,
    loginStep,
    setLoginStep,
    totpCodeInput,
    setTotpCodeInput,
    emergencyCodeInput,
    setEmergencyCodeInput,
    unlockError,
    setUnlockError,
    unlockLoading,
    setUnlockLoading,
    totpSetupActive,
    setTotpSetupActive,
    draftSecret,
    setDraftSecret,
    draftBackupCodes,
    setDraftBackupCodes,
    setupCodeInput,
    setSetupCodeInput,
    setupError,
    setSetupError,
    copiedSecret,
    setCopiedSecret,
    copiedDraftBackupCodes,
    setCopiedDraftBackupCodes,
    showChangePassword,
    setShowChangePassword,
    newAdminPassword,
    setNewAdminPassword,
    confirmAdminPassword,
    setConfirmAdminPassword,
    changePassword2FACode,
    setChangePassword2FACode,
    changePasswordError,
    setChangePasswordError,
    changePasswordLoading,
    setChangePasswordLoading,
    directOldPassword,
    setDirectOldPassword,
    directNewPassword,
    setDirectNewPassword,
    directConfirmPassword,
    setDirectConfirmPassword,
    directPasswordError,
    setDirectPasswordError,
    showBackupCodesManager,
    setShowBackupCodesManager,
    backupCodesAuthInput,
    setBackupCodesAuthInput,
    backupCodesUnlocked,
    setBackupCodesUnlocked,
    backupCodesError,
    setBackupCodesError,
    copiedActiveBackupCodes,
    setCopiedActiveBackupCodes,
    showDisable2FA,
    setShowDisable2FA,
    disable2FACode,
    setDisable2FACode,
    disable2FAError,
    setDisable2FAError,
    disable2FALoading,
    setDisable2FALoading,
    handleAddAllowedMember,
    handleRemoveAllowedMember,
    handleSaveMemberPassword,
    handleTotpStepSubmit,
    handleEmergencyBackupSubmit,
    handleStartTotpSetup,
    handleConfirmTotpSetup,
    handleDownloadBackupCodes,
    handleCopyBackupCodes,
    handleChangePasswordWith2FA,
    handleChangePasswordDirect,
    handleUnlockBackupCodesView,
    handleRegenerateBackupCodes,
    handleDisable2FA,
    showBanner,
    buildInitialCountState,
    handleLogin,
    handleCreateCategory,
    handleDeleteCategory,
    handleSaveInventoryCounts,
    startEditItem,
    handleConfirmClone,
    resetItemForm,
    handleSaveItemForm,
    handleCsvFileUpload,
    adminDashboardUsernames,
    adminDashboardSuggestions,
    handleToggleAdminDashboardAccess,
    filteredMemberAccounts,
    shareUrl,
  };
}

export type AdminState = ReturnType<typeof useAdminState>;
