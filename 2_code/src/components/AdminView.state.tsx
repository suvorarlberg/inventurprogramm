import { useDelayedSearch } from '../hooks/useDelayedSearch';
import React, { useState, useEffect } from 'react';
import {
  AppSettings,
  CategoryInfo,
  InventoryItem,
  InventoryTransaction,
  MemberAccount,
} from '../types';
import { CATEGORIES, DEFAULT_ALLOWED_MEMBERS } from '../data/defaultData';
import { formatGermanNumber, normalizeExpiryDate, roundStock } from '../utils/units';
import {
  defaultShortLabel,
  editCategory,
  freeCategoryId,
  sameLabel,
  type CategoryEdit,
} from '../logic/categories';
import { parseInventoryCsv, slugifyCategoryId } from '../utils/csvHelper';
import { buildShareableAppUrl } from '../utils/pocketbaseSync';
import { StorageLocationSpot } from '../utils/storageLocations';
import { LabelSizeOption } from './ShelfQrPrintManager';

export interface AdminViewProps {
  items: InventoryItem[];
  transactions: InventoryTransaction[];
  settings: AppSettings;
  /** Das angemeldete Konto */
  currentAccount: MemberAccount;
  isCurrentUserAdmin?: boolean;
  canDoInitialInventory?: boolean;
  onSaveInitialInventory: (
    updatedQuantities: Record<string, number>,
    note?: string,
    updatedExpiries?: Record<string, string | undefined>,
  ) => void;
  onUpsertItem: (item: InventoryItem) => void;
  /** Ergebnis des Artikel-Formulars: speichern und entfernte Flaschengrößen löschen */
  onSaveItems: (upserts: InventoryItem[], deleteIds: string[]) => void;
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
  /** Nur für Admins: nach „Logbuch abschließen“ die übrigen Buchungen behalten */
  onKeepOnlyTransactions?: (keepIds: string[]) => void;
}

/** Zustand und Aktionen des Admin-Bereichs. Die Ansichten bekommen alles über das Ergebnis. */
export function useAdminState(props: AdminViewProps) {
  const {
    items,
    transactions,
    settings,
    currentAccount,
    isCurrentUserAdmin,
    canDoInitialInventory,
    onSaveInitialInventory,
    onUpsertItem,
    onSaveItems,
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
    onKeepOnlyTransactions,
  } = props;

  const activeCategories = settings.categories?.length ? settings.categories : CATEGORIES;
  const activeAllowedMembers = [
    ...(Array.isArray(settings.allowedMembers) && settings.allowedMembers.length > 0
      ? settings.allowedMembers
      : DEFAULT_ALLOWED_MEMBERS),
  ].sort((a, b) => a.localeCompare(b, 'de'));
  const [adminSubTab, setAdminSubTab] = useState<
    | 'inventory'
    | 'items'
    | 'categories'
    | 'locations'
    | 'users'
    | 'permissions'
    | 'twofactor'
    | 'settings'
    | 'csv'
    | 'maintenance'
  >('items');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  // State für Stellplatz-QR-Code-Druck & Scanner im Admin-Bereich
  const [printMode, setPrintMode] = useState<'door_qr' | 'shelf_labels'>('door_qr');
  const [spotsToPrint, setSpotsToPrint] = useState<StorageLocationSpot[]>([]);
  const [printLabelSize, setPrintLabelSize] = useState<LabelSizeOption>('standard_3col');
  const [printQrMode, setPrintQrMode] = useState<'url' | 'short_code'>('url');
  const [adminQuickSpotItem, setAdminQuickSpotItem] = useState<InventoryItem | null>(null);
  const [adminSelectedSpot, setAdminSelectedSpot] = useState<StorageLocationSpot | null>(null);
  const [adminSpotScannerOpen, setAdminSpotScannerOpen] = useState(false);
  const [adminSubItemsParent, setAdminSubItemsParent] = useState<InventoryItem | null>(null);
  const [cloningItem, setCloningItem] = useState<InventoryItem | null>(null);
  // State für Erstinventur (itemId -> { main: string, sub: string, expiryDate: string })
  const [counts, setCounts] = useState<
    Record<string, { main: string; sub: string; expiryDate: string }>
  >(() => buildInitialCountState(items));
  const [inventoryNote, setInventoryNote] = useState('Erstinventur / Bestandszählung');

  // State für Neue Kategorie anlegen
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryShort, setNewCategoryShort] = useState('');
  const [newCategoryReturnable, setNewCategoryReturnable] = useState(false);

  // State für Artikel anlegen / bearbeiten (merkt sich zuletzt gewählte Einheit, Kiste, MHD & Kategorie)
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  // Das Artikel-Formular öffnet sich als Fenster, erst auf Klick
  const [itemFormOpen, setItemFormOpen] = useState(false);
  const [adminItemFilter, setAdminItemFilter] = useState<'all' | 'expired' | 'warning'>('all');
  const adminItemSearch = useDelayedSearch();
  // State für Einstellungen
  const [settingsForm, setSettingsForm] = useState<AppSettings>(settings);
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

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

  function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    const label = newCategoryName.trim();
    if (!label) return;

    if (activeCategories.some((c) => sameLabel(c.label, label))) {
      showBanner(`Die Kategorie „${label}“ existiert bereits.`);
      return;
    }

    const shortLabel = newCategoryShort.trim() || defaultShortLabel(label);

    const newCat: CategoryInfo = {
      id: freeCategoryId(activeCategories, slugifyCategoryId(label)),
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
    showBanner(`Neue Kategorie „${newCat.label}“ erfolgreich angelegt!`);
  }

  /** Speichert eine geänderte Kategorie. Gibt den Grund zurück, wenn es nicht geht. */
  function handleEditCategory(catId: string, edit: CategoryEdit): string | null {
    // Beim Abgleich gilt der Server, eine Änderung ohne Empfang ginge also wieder verloren
    if (settings.pocketbaseUrl && !navigator.onLine) {
      return 'Kategorien lassen sich nur mit Internetverbindung ändern.';
    }
    const result = editCategory(activeCategories, catId, edit);
    if ('error' in result) return result.error;
    const nextSettings = { ...settings, categories: result.categories };
    setSettingsForm(nextSettings);
    onUpdateSettings(nextSettings);
    showBanner(`Kategorie „${edit.label.trim()}“ wurde gespeichert.`);
    return null;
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
    setEditingItem(null);
    setItemFormOpen(true);
  }

  function closeItemForm() {
    setItemFormOpen(false);
    setEditingItem(null);
  }

  function startEditItem(item: InventoryItem) {
    setEditingItem(item);
    setItemFormOpen(true);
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

  const shareUrl = buildShareableAppUrl(settingsForm);

  return {
    items,
    transactions,
    settings,
    currentAccount,
    isCurrentUserAdmin,
    canDoInitialInventory,
    onSaveInitialInventory,
    onUpsertItem,
    onSaveItems,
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
    onKeepOnlyTransactions,
    activeCategories,
    activeAllowedMembers,
    adminSubTab,
    setAdminSubTab,
    statusMessage,
    setStatusMessage,
    printMode,
    setPrintMode,
    spotsToPrint,
    setSpotsToPrint,
    printLabelSize,
    setPrintLabelSize,
    printQrMode,
    setPrintQrMode,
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
    editingItem,
    itemFormOpen,
    setItemFormOpen,
    openNewItemForm,
    closeItemForm,
    setEditingItem,
    adminItemFilter,
    setAdminItemFilter,
    adminItemSearch,
    settingsForm,
    setSettingsForm,
    copiedSql,
    setCopiedSql,
    copiedLink,
    setCopiedLink,
    showBanner,
    buildInitialCountState,
    handleCreateCategory,
    handleEditCategory,
    handleDeleteCategory,
    handleSaveInventoryCounts,
    startEditItem,
    handleConfirmClone,
    handleCsvFileUpload,
    shareUrl,
  };
}

export type AdminState = ReturnType<typeof useAdminState>;
