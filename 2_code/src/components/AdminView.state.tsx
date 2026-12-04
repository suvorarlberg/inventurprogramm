import React, { useState, useEffect } from 'react';
import {
  AppSettings,
  CategoryId,
  CategoryInfo,
  InventoryItem,
  InventoryTransaction,
  MemberAccount,
  SpiceFillLevel,
  UnitProfile,
} from '../types';
import { CATEGORIES, DEFAULT_ALLOWED_MEMBERS } from '../data/defaultData';
import { formatGermanNumber, normalizeExpiryDate, roundStock } from '../utils/units';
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
  >('inventory');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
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
    showBanner,
    buildInitialCountState,
    handleCreateCategory,
    handleDeleteCategory,
    handleSaveInventoryCounts,
    startEditItem,
    handleConfirmClone,
    resetItemForm,
    handleSaveItemForm,
    handleCsvFileUpload,
    shareUrl,
  };
}

export type AdminState = ReturnType<typeof useAdminState>;
