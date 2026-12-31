import { useCallback, useEffect, useState } from 'react';
import { AppSettings, InventoryItem, InventoryTransaction, SpiceFillLevel } from '../types';
import {
  deleteItemFromPocketBase,
  deleteTransactionFromPocketBase,
  pushToPocketBase,
} from '../utils/pocketbaseSync';
import { followQuantity, recordEdits } from '../logic/itemEdits';
import { getItemEdits, setItemEdits } from '../state/itemEdits';
import { showMessage } from '../components/ui/dialogs';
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

/** Eine abgelehnte Änderung verschwindet beim nächsten Abgleich. Das soll nicht unbemerkt passieren. */
export function reportRejectedEdits(names: string[]) {
  if (names.length > 0) showMessage(`Vom Server abgelehnte Änderung: ${names.join(', ')}`, 'no');
}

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
      setItemEdits(followQuantity(getItemEdits(), nextItems));
      setItems(nextItems);
      if (nextTxs !== transactions) setTransactions(nextTxs);
      if (!canPush || !navigator.onLine) return;
      pushToPocketBase(settings, nextItems, nextTxs)
        .then((result) => {
          if (result) {
            setTransactions((prev) => applyPushResult(prev, result.pushed, result.rejected));
            reportRejectedEdits(result.rejectedEdits);
          }
        })
        .catch(() => {});
    },
    [settings, canPush, transactions],
  );

  const now = () => new Date().toISOString();

  /** Artikel bearbeitet (keine Buchung): Änderung merken, bis sie sicher auf dem Server ist */
  function commitEdit(nextItems: InventoryItem[]) {
    if (canPush) setItemEdits(recordEdits(getItemEdits(), items, nextItems, now()));
    commit(nextItems);
  }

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
      commitEdit(upsertItem(items, item, now()));
    },

    bulkUpsertItems(itemsToSave: InventoryItem[]) {
      if (itemsToSave.length === 0) return;
      commitEdit(bulkUpsertItems(items, itemsToSave, now()));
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
      commitEdit(next);
    },

    updateItemExpiry(itemId: string, expiryDate?: string) {
      commitEdit(patchItem(items, itemId, { expiryDate: expiryDate || undefined }, now()));
    },

    updateItemSpiceLevel(itemId: string, level: SpiceFillLevel) {
      commitEdit(patchItem(items, itemId, { openPackLevel: level }, now()));
    },

    updateItemLocation(itemId: string, location?: string) {
      commitEdit(bulkUpdateLocations(items, [itemId], location, now()));
    },

    bulkUpdateItemLocations(itemIds: string[], location?: string) {
      if (itemIds.length === 0) return;
      commitEdit(bulkUpdateLocations(items, itemIds, location, now()));
    },

    addSubItems(parentItem: InventoryItem, newSubItems: InventoryItem[]) {
      if (newSubItems.length === 0) return;
      commitEdit(addSubItems(items, parentItem, newSubItems, now()));
    },

    assignItemToParent(itemId: string, parentItem: InventoryItem | null) {
      commitEdit(assignItemsToParent(items, [itemId], parentItem, now()));
    },

    bulkAssignItemsToParent(itemIds: string[], parentItem: InventoryItem | null) {
      if (itemIds.length === 0) return;
      commitEdit(assignItemsToParent(items, itemIds, parentItem, now()));
    },

    deleteItem(itemId: string) {
      if (canPush && navigator.onLine) {
        deleteItemFromPocketBase(settings, itemId).catch(() => {});
      }
      commitEdit(deleteItem(items, itemId, now()));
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
      // Der Import ersetzt alles, frühere Änderungen gelten nicht mehr
      setItemEdits({});
      setItems(newItems);
      setTransactions(nextTxs);
      if (nextSettings.pocketbaseUrl?.trim() && navigator.onLine) {
        pushToPocketBase(nextSettings, newItems, nextTxs).catch(() => {});
      }
    },
  };

  return { items, setItems, transactions, setTransactions, ...handlers };
}
