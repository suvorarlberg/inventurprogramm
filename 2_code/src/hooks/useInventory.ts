import { useCallback, useEffect, useState } from 'react';
import { AppSettings, InventoryItem, InventoryTransaction, SpiceFillLevel } from '../types';
import {
  deleteItemFromPocketBase,
  deleteTransactionFromPocketBase,
  pushToPocketBase,
} from '../utils/pocketbaseSync';
import { loadItems, loadTransactions, saveToStorage, STORAGE_KEYS } from '../state/storage';
import {
  addSubItems,
  applyBooking,
  applyInventoryCount,
  assignItemsToParent,
  BookingParams,
  bulkUpdateLocations,
  bulkUpsertItems,
  deleteItem,
  applyPushResult,
  patchItem,
  undoTransaction,
  upsertItem,
} from '../logic/inventory';

/**
 * Bestand und Buchungen: liegen sofort auf dem Gerät und gehen, wenn möglich, gleich an den Server.
 * Ohne Empfang bleiben Buchungen offen und der Abgleich (useCloudSync) holt sie später nach.
 */
export function useInventory(settings: AppSettings) {
  const [items, setItems] = useState<InventoryItem[]>(loadItems);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>(loadTransactions);

  useEffect(() => saveToStorage(STORAGE_KEYS.ITEMS, items), [items]);
  useEffect(() => saveToStorage(STORAGE_KEYS.TRANSACTIONS, transactions), [transactions]);

  const canPush = Boolean(settings.pocketbaseUrl?.trim());

  /** Neuen Stand übernehmen und, wenn Empfang da ist, gleich hochladen */
  const commit = useCallback(
    (nextItems: InventoryItem[], nextTxs: InventoryTransaction[] = transactions) => {
      setItems(nextItems);
      if (nextTxs !== transactions) setTransactions(nextTxs);
      if (!canPush || !navigator.onLine) return;
      pushToPocketBase(settings, nextItems, nextTxs)
        .then((result) => {
          if (result) {
            setTransactions((prev) => applyPushResult(prev, result.pushed, result.rejected));
          }
        })
        .catch(() => {});
    },
    [settings, canPush, transactions],
  );

  const now = () => new Date().toISOString();

  const handlers = {
    executeBooking(params: BookingParams) {
      const next = applyBooking({ items, transactions }, params, now(), `tx-${Date.now()}`);
      commit(next.items, next.transactions);
    },

    saveInitialInventory(
      updatedQuantities: Record<string, number>,
      note?: string,
      updatedExpiries?: Record<string, string | undefined>,
      personName?: string,
    ) {
      const next = applyInventoryCount(
        { items, transactions },
        updatedQuantities,
        note,
        updatedExpiries,
        now(),
        `tx-inv-${Date.now()}`,
        personName,
      );
      commit(next.items, next.transactions);
    },

    /** Nach „Logbuch abschließen“: nur noch diese Buchungen auf dem Gerät behalten */
    keepOnlyTransactions(keepIds: string[]) {
      const keep = new Set(keepIds);
      setTransactions((prev) => prev.filter((t) => keep.has(t.id) || !t.synced));
    },

    undoTransaction(txId: string) {
      const next = undoTransaction({ items, transactions }, txId, now());
      if (!next) return;
      if (canPush && navigator.onLine) {
        deleteTransactionFromPocketBase(settings, txId).catch(() => {});
      }
      commit(next.items, next.transactions);
    },

    upsertItem(item: InventoryItem) {
      commit(upsertItem(items, item, now()));
    },

    bulkUpsertItems(itemsToSave: InventoryItem[]) {
      if (itemsToSave.length === 0) return;
      commit(bulkUpsertItems(items, itemsToSave, now()));
    },

    /** Ergebnis des Artikel-Formulars: Artikel speichern, entfernte Flaschengrößen löschen */
    saveItems(upserts: InventoryItem[], deleteIds: string[] = []) {
      let next = upserts.length > 0 ? bulkUpsertItems(items, upserts, now()) : items;
      for (const id of deleteIds) {
        if (canPush && navigator.onLine) {
          deleteItemFromPocketBase(settings, id).catch(() => {});
        }
        next = deleteItem(next, id, now());
      }
      commit(next);
    },

    updateItemExpiry(itemId: string, expiryDate?: string) {
      commit(patchItem(items, itemId, { expiryDate: expiryDate || undefined }, now()));
    },

    updateItemSpiceLevel(itemId: string, level: SpiceFillLevel) {
      commit(patchItem(items, itemId, { openPackLevel: level }, now()));
    },

    updateItemLocation(itemId: string, location?: string) {
      commit(bulkUpdateLocations(items, [itemId], location, now()));
    },

    bulkUpdateItemLocations(itemIds: string[], location?: string) {
      if (itemIds.length === 0) return;
      commit(bulkUpdateLocations(items, itemIds, location, now()));
    },

    addSubItems(parentItem: InventoryItem, newSubItems: InventoryItem[]) {
      if (newSubItems.length === 0) return;
      commit(addSubItems(items, parentItem, newSubItems, now()));
    },

    assignItemToParent(itemId: string, parentItem: InventoryItem | null) {
      commit(assignItemsToParent(items, [itemId], parentItem, now()));
    },

    bulkAssignItemsToParent(itemIds: string[], parentItem: InventoryItem | null) {
      if (itemIds.length === 0) return;
      commit(assignItemsToParent(items, itemIds, parentItem, now()));
    },

    deleteItem(itemId: string) {
      if (canPush && navigator.onLine) {
        deleteItemFromPocketBase(settings, itemId).catch(() => {});
      }
      commit(deleteItem(items, itemId, now()));
    },

    /** CSV-Import: ersetzt alle Artikel. Die Kategorien stehen schon in nextSettings. */
    bulkImportItems(newItems: InventoryItem[], summaryNote: string, nextSettings: AppSettings) {
      const importTx: InventoryTransaction = {
        id: `tx-csv-${Date.now()}`,
        timestamp: now(),
        type: 'initial_inventory',
        personName: 'Admin',
        eventName: 'CSV-Import',
        note: summaryNote,
        status: 'completed',
        items: [],
        synced: false,
      };
      const nextTxs = [importTx, ...transactions];
      setItems(newItems);
      setTransactions(nextTxs);
      if (nextSettings.pocketbaseUrl?.trim() && navigator.onLine) {
        pushToPocketBase(nextSettings, newItems, nextTxs).catch(() => {});
      }
    },
  };

  return { items, setItems, transactions, setTransactions, ...handlers };
}
