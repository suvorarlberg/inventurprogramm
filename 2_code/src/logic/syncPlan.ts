import { InventoryItem, InventoryTransaction } from '../types';
import { applyEdit, ItemEdits } from './itemEdits';
import { roundStock } from '../utils/units';

/**
 * Felder, die Mitglieder an Artikeln ändern dürfen (Buchen, MHD, Stellplatz, Kiste, Füllstand).
 * Muss zu MEMBER_ITEM_FIELDS in server/pb_hooks/keller_rights.js passen, ein Test prüft das.
 */
export const MEMBER_ITEM_FIELDS = [
  'quantity',
  'updatedAt',
  'expiryDate',
  'location',
  'parentItemId',
  'openPackLevel',
] as const;

/** Was der Server zu einem Artikel gerade gespeichert hat */
export interface ServerItemRow {
  quantity: number;
  updatedAt?: string;
  payload?: InventoryItem | null;
}

function time(iso?: string): number {
  const t = iso ? new Date(iso).getTime() : NaN;
  return Number.isFinite(t) ? t : 0;
}

/**
 * Welche Artikel hochgeladen werden und mit welchem Bestand.
 *
 * Bisher hat jedes Gerät seinen ganzen Bestand hochgeladen. Ein Handy, das länger offline war, hat
 * so die Buchungen aller anderen überschrieben. Jetzt gilt:
 * - Buchungen, die der Server noch nicht kennt, werden als Änderung auf den Stand des Servers
 *   gerechnet (Server-Bestand + Entnahmen/Rückgaben/Befüllungen dieses Geräts). Die übrigen Angaben
 *   des Artikels kommen dabei vom Server, damit z. B. ein neuer Name eines Admins erhalten bleibt.
 * - Eine Zählung setzt den Bestand fest, so wie gezählt.
 * - Noch nicht hochgeladene Änderungen (`edits`, z. B. MHD) kommen auf den Stand des Servers.
 * - Ohne neue Buchung wird ein Artikel nur hochgeladen, wenn er auf dem Gerät neuer ist als auf dem
 *   Server, also dort zuletzt bearbeitet wurde.
 * - Artikel, die der Server nicht kennt, sind neu und werden angelegt.
 *
 * `serverRows` und `knownTxIds` sind nach der Server-ID geschlüsselt (siehe toServerId).
 */
export function planItemPush(
  localItems: InventoryItem[],
  serverRows: Map<string, ServerItemRow>,
  transactions: InventoryTransaction[],
  knownTxIds: Set<string>,
  toServerId: (id: string) => string,
  /** Bei Mitgliedern: nur diese Felder ändern und keine Artikel anlegen (siehe server/pb_hooks) */
  memberFields?: readonly string[],
  /** Mitglied mit dem Recht „Neue Artikel anlegen“ */
  memberCanCreate = false,
  edits: ItemEdits = {},
): InventoryItem[] {
  const delta = new Map<string, number>();
  const counted = new Set<string>();
  const restocked = new Set<string>();

  for (const tx of transactions) {
    if (tx.synced || knownTxIds.has(toServerId(tx.id))) continue;
    for (const line of tx.items) {
      if (tx.type === 'initial_inventory') {
        counted.add(line.itemId);
      } else {
        if (tx.type === 'restock') restocked.add(line.itemId);
        delta.set(line.itemId, roundStock((delta.get(line.itemId) || 0) + line.quantityChange));
      }
    }
  }

  const result: InventoryItem[] = [];
  for (const item of localItems) {
    const row = serverRows.get(toServerId(item.id));
    if (!row) {
      if (!memberFields || memberCanCreate) result.push(item);
      continue;
    }

    // Eine Zählung machen nur Admins und wer „Bestand zählen“ darf
    if (counted.has(item.id)) {
      result.push(item);
      continue;
    }

    const change = delta.get(item.id);
    const edit = edits[item.id];
    if (edit && row.payload) {
      const base = { ...row.payload, id: item.id, quantity: row.quantity };
      const edited = applyEdit(base, edit);
      // Von Hand geänderter Bestand enthält die Buchungen dieses Geräts schon (followQuantity)
      if (!('quantity' in edit.fields)) {
        edited.quantity = roundStock(Math.max(0, row.quantity + (change ?? 0)));
      }
      if (restocked.has(item.id) && item.expiryDate) edited.expiryDate = item.expiryDate;
      result.push(edited);
      continue;
    }

    if (change !== undefined) {
      const base = row.payload ? { ...row.payload, id: item.id } : item;
      result.push({
        ...base,
        quantity: roundStock(Math.max(0, row.quantity + change)),
        // Beim Befüllen kann sich das Ablaufdatum geändert haben
        expiryDate: restocked.has(item.id) && item.expiryDate ? item.expiryDate : base.expiryDate,
        updatedAt: time(item.updatedAt) > time(row.updatedAt) ? item.updatedAt : base.updatedAt,
      });
      continue;
    }

    if (time(item.updatedAt) > time(row.updatedAt)) result.push(item);
  }
  if (!memberFields) return result;

  // Mitglieder: alles außer den erlaubten Feldern so lassen, wie es auf dem Server steht
  return result.map((item) => {
    const base = serverRows.get(toServerId(item.id))?.payload;
    if (!base) return item;
    const merged: Record<string, unknown> = { ...base, id: item.id };
    for (const field of memberFields) {
      merged[field] = (item as unknown as Record<string, unknown>)[field];
    }
    // Inventur: Bei Leihgeräten ist der Mindestbestand der gezählte Bestand
    if (base.isReturnable && item.minStock === item.quantity) merged.minStock = item.minStock;
    return merged as unknown as InventoryItem;
  });
}
