import {
  BookingMode,
  CartEntry,
  InventoryItem,
  InventoryTransaction,
  ReturnCredit,
  TransactionLineItem,
} from '../types';
import { LEGACY_DEMO_ITEM_IDS, LEGACY_DEMO_TX_IDS } from '../data/defaultData';
import { roundStock, toPrimaryUnitQuantity } from '../utils/units';

/**
 * Reine Rechenfunktionen für Bestand und Buchungen. Sie ändern nichts, sondern geben den neuen Stand
 * zurück. Speichern und Abgleichen übernimmt useInventory. So lassen sie sich ohne Browser testen.
 */

export interface InventoryState {
  items: InventoryItem[];
  transactions: InventoryTransaction[];
}

export interface BookingParams {
  mode: BookingMode;
  entries: CartEntry[];
  personName?: string;
  eventName?: string;
  note?: string;
  relatedTransactionId?: string;
}

/** Entfernt Platzhalter und frühere Beispiel-Artikel */
export function cleanItems(items: InventoryItem[]): InventoryItem[] {
  return (
    items
      .filter(
        (i) =>
          i &&
          typeof i.id === 'string' &&
          !i.id.startsWith('__') &&
          !LEGACY_DEMO_ITEM_IDS.has(i.id),
      )
      // Alten Artikeln fehlen die Suchbegriffe. Ohne sie stürzen Texterkennung und Suche ab.
      .map((i) => (Array.isArray(i.aliases) ? i : { ...i, aliases: [] }))
  );
}

/** Entfernt frühere Beispiel-Buchungen */
export function cleanTransactions(transactions: InventoryTransaction[]): InventoryTransaction[] {
  return transactions.filter((t) => !LEGACY_DEMO_TX_IDS.has(t.id));
}

/**
 * Wie viel von einer entnommenen Position noch offen ist (in der Haupteinheit).
 * Bei einer abgeschlossenen Entnahme bleiben nur Leihgeräte offen, die nie zurückgebucht wurden.
 * Das betrifft Entnahmen, die eine ältere Version beim Rückbuchen zu früh abgeschlossen hat.
 */
export function openQuantityOfLine(
  tx: InventoryTransaction,
  line: TransactionLineItem,
  item?: InventoryItem,
): number {
  if (line.settled) return 0;
  if (tx.status === 'completed' && !item?.isReturnable) return 0;
  return Math.max(0, roundStock(Math.abs(line.quantityChange) - (line.returnedQuantity || 0)));
}

function itemLookup(items: InventoryItem[]) {
  const byId = new Map(items.map((i) => [i.id, i]));
  return (id: string) => byId.get(id);
}

/** Ist bei dieser Entnahme noch etwas offen? */
export function isWithdrawalOpen(tx: InventoryTransaction, items: InventoryItem[]): boolean {
  if (tx.type !== 'withdraw') return false;
  const find = itemLookup(items);
  return tx.items.some((line) => openQuantityOfLine(tx, line, find(line.itemId)) > 0.0001);
}

/** Status einer Entnahme: abgeschlossen erst, wenn keine Position mehr offen ist */
function withdrawStatus(
  tx: InventoryTransaction,
  find: (id: string) => InventoryItem | undefined,
): 'completed' | 'partially_returned' {
  const open = tx.items.some((l) => openQuantityOfLine(tx, l, find(l.itemId)) > 0.0001);
  return open ? 'partially_returned' : 'completed';
}

export type LineReturnState = 'open' | 'returned' | 'consumed' | 'missing';

/**
 * Was aus einer entnommenen Position geworden ist, fürs Logbuch. Mengen in der eingegebenen Einheit.
 * - open: noch ausgeliehen, die Entnahme ist noch offen
 * - returned: vollständig zurück
 * - consumed: Verbrauchsmaterial, der Rest wurde verbraucht
 * - missing: Leihgerät, die Entnahme ist abgeschlossen, aber es wurde nicht alles zurückgebucht
 */
export function lineReturnInfo(
  tx: InventoryTransaction,
  line: TransactionLineItem,
  item?: InventoryItem,
): { state: LineReturnState; returned: number; open: number } {
  const taken = Math.abs(line.quantityChange);
  const factor = taken > 0 ? line.enteredAmount / taken : 1;
  const returnedPrimary = Math.min(taken, line.returnedQuantity || 0);
  const restPrimary = Math.max(0, roundStock(taken - returnedPrimary));
  const returned = roundStock(returnedPrimary * factor);
  const rest = roundStock(restPrimary * factor);
  if (restPrimary <= 0.0001) return { state: 'returned', returned, open: 0 };
  if (openQuantityOfLine(tx, line, item) <= 0.0001)
    return { state: 'consumed', returned, open: rest };
  return { state: tx.status === 'completed' ? 'missing' : 'open', returned, open: rest };
}

/** Wie viel pro Artikel noch entnommen und nicht zurückgegeben ist (in der Haupteinheit) */
export function openBorrowedByItem(
  transactions: InventoryTransaction[],
  items: InventoryItem[],
  onlyTransactionId?: string,
): Record<string, number> {
  const find = itemLookup(items);
  const result: Record<string, number> = {};
  for (const tx of transactions) {
    if (tx.type !== 'withdraw') continue;
    if (onlyTransactionId && tx.id !== onlyTransactionId) continue;
    for (const line of tx.items) {
      const rem = openQuantityOfLine(tx, line, find(line.itemId));
      if (rem > 0) result[line.itemId] = roundStock((result[line.itemId] || 0) + rem);
    }
  }
  return result;
}

/**
 * Logbuch abschließen: Was bleibt, was kommt weg. Es bleiben Entnahmen, bei denen noch etwas offen
 * ist, die Rückgaben dazu (damit man sie noch stornieren kann) und alles, was noch nicht auf dem
 * Server ist. Bestände ändern sich dabei nicht, die stehen bei den Artikeln.
 */
export function planLogbookCut(
  transactions: InventoryTransaction[],
  items: InventoryItem[],
): { keep: InventoryTransaction[]; remove: InventoryTransaction[] } {
  const openIds = new Set(
    transactions.filter((tx) => isWithdrawalOpen(tx, items)).map((tx) => tx.id),
  );
  const keep: InventoryTransaction[] = [];
  const remove: InventoryTransaction[] = [];
  for (const tx of transactions) {
    const belongsToOpen =
      tx.type === 'return' &&
      ((tx.relatedTransactionId && openIds.has(tx.relatedTransactionId)) ||
        tx.returnCredits?.some((c) => openIds.has(c.withdrawalId)));
    if (!tx.synced || openIds.has(tx.id) || belongsToOpen) keep.push(tx);
    else remove.push(tx);
  }
  return { keep, remove };
}

/** Entnahme, Rückgabe oder Befüllung buchen */
export function applyBooking(
  state: InventoryState,
  params: BookingParams,
  now: string,
  txId: string,
): InventoryState {
  const { items, transactions } = state;
  const openBorrowed = openBorrowedByItem(transactions, items, params.relatedTransactionId);
  const find = itemLookup(items);
  const isOutOrBack = params.mode === 'withdraw' || params.mode === 'return';

  const lineItems: TransactionLineItem[] = [];
  const nextItems = items.map((item) => {
    const entry = params.entries.find((e) => e.itemId === item.id);
    if (!entry || entry.amount <= 0) return item;

    let deltaPrimary = toPrimaryUnitQuantity(item, entry.amount, entry.unit);

    // Nie mehr entnehmen, als im Keller ist
    if (params.mode === 'withdraw') {
      deltaPrimary = Math.min(deltaPrimary, Math.max(0, roundStock(item.quantity)));
      if (deltaPrimary <= 0) return item;
    }

    // Nie mehr zurückgeben, als entnommen wurde
    if (params.mode === 'return') {
      deltaPrimary = Math.min(deltaPrimary, openBorrowed[item.id] || 0);
      if (deltaPrimary <= 0) return item;
    }

    const signedChange = params.mode === 'withdraw' ? -deltaPrimary : deltaPrimary;
    const previousStock = item.quantity;
    const newStock = roundStock(Math.max(0, previousStock + signedChange));

    const enteredInSubUnit =
      isOutOrBack &&
      item.subUnit &&
      item.subUnitsPerUnit &&
      item.subUnitsPerUnit > 1 &&
      entry.unit.toLowerCase() === item.subUnit.toLowerCase();
    const effectiveEnteredAmount = enteredInSubUnit
      ? roundStock(deltaPrimary * (item.subUnitsPerUnit as number))
      : isOutOrBack
        ? deltaPrimary
        : entry.amount;

    lineItems.push({
      itemId: item.id,
      itemName: item.name,
      quantityChange: signedChange,
      enteredAmount: effectiveEnteredAmount,
      enteredUnit: entry.unit,
      previousStock,
      newStock,
      returnedQuantity: 0,
    });

    return {
      ...item,
      quantity: newStock,
      expiryDate:
        params.mode === 'restock' && entry.expiryDate ? entry.expiryDate : item.expiryDate,
      updatedAt: now,
    };
  });

  const newTx: InventoryTransaction = {
    id: txId,
    timestamp: now,
    type: params.mode,
    personName: params.personName,
    eventName: params.eventName,
    note: params.note,
    relatedTransactionId: params.relatedTransactionId,
    status: params.mode === 'withdraw' ? 'open_loan' : 'completed',
    items: lineItems,
    synced: false,
  };

  // Rückgabe ohne bestimmte Entnahme: auf offene Entnahmen anrechnen, älteste zuerst
  const remainingCredit: Record<string, number> = {};
  if (params.mode === 'return' && !params.relatedTransactionId) {
    for (const li of lineItems) remainingCredit[li.itemId] = Math.abs(li.quantityChange);
  }

  const credits: ReturnCredit[] = [];
  const updatedExistingTxs = [...transactions]
    .reverse()
    .map((tx) => {
      if (params.relatedTransactionId && tx.id === params.relatedTransactionId) {
        // Rückgabe zu einem Event: Verbrauchsmaterial ist damit erledigt (der Rest wurde verbraucht).
        // Leihgeräte bleiben offen, bis sie vollständig zurück sind.
        const updatedLines = tx.items.map((line) => {
          const retEntry = lineItems.find((l) => l.itemId === line.itemId);
          const returnedQuantity = retEntry
            ? roundStock(
                Math.min(
                  Math.abs(line.quantityChange),
                  (line.returnedQuantity || 0) + Math.abs(retEntry.quantityChange),
                ),
              )
            : line.returnedQuantity;
          const settled = line.settled || !find(line.itemId)?.isReturnable;
          const credited = roundStock((returnedQuantity || 0) - (line.returnedQuantity || 0));
          const newlySettled = settled && !line.settled;
          if (credited > 0 || newlySettled) {
            credits.push({
              withdrawalId: tx.id,
              itemId: line.itemId,
              quantity: Math.max(0, credited),
              ...(newlySettled ? { settled: true } : {}),
            });
          }
          return {
            ...line,
            ...(returnedQuantity !== undefined ? { returnedQuantity } : {}),
            ...(settled ? { settled: true } : {}),
          };
        });
        const updated = { ...tx, items: updatedLines };
        return { ...updated, status: withdrawStatus(updated, find), synced: false };
      }

      if (params.mode === 'return' && !params.relatedTransactionId && tx.type === 'withdraw') {
        let touched = false;
        const updatedLines = tx.items.map((line) => {
          const toCredit = remainingCredit[line.itemId] || 0;
          if (toCredit <= 0) return line;
          const alreadyRet = line.returnedQuantity || 0;
          const openQty = openQuantityOfLine(tx, line, find(line.itemId));
          if (openQty <= 0) return line;
          const applied = roundStock(Math.min(openQty, toCredit));
          remainingCredit[line.itemId] = roundStock(toCredit - applied);
          touched = true;
          credits.push({ withdrawalId: tx.id, itemId: line.itemId, quantity: applied });
          return { ...line, returnedQuantity: roundStock(alreadyRet + applied) };
        });

        if (touched) {
          const updated = { ...tx, items: updatedLines };
          return { ...updated, status: withdrawStatus(updated, find), synced: false };
        }
      }

      return tx;
    })
    .reverse();

  return {
    items: nextItems,
    transactions: [
      ...(lineItems.length > 0
        ? [credits.length ? { ...newTx, returnCredits: credits } : newTx]
        : []),
      ...updatedExistingTxs,
    ],
  };
}

/** Bestandszählung (Erstinventur) übernehmen */
export function applyInventoryCount(
  state: InventoryState,
  updatedQuantities: Record<string, number>,
  note: string | undefined,
  updatedExpiries: Record<string, string | undefined> | undefined,
  now: string,
  txId: string,
  personName = 'Admin',
): InventoryState {
  const changedLines: TransactionLineItem[] = [];

  const nextItems = state.items.map((item) => {
    const counted = updatedQuantities[item.id];
    const expiryCandidate = updatedExpiries ? updatedExpiries[item.id] : undefined;
    const expiryChanged =
      updatedExpiries &&
      expiryCandidate !== undefined &&
      (expiryCandidate || undefined) !== item.expiryDate;

    if (counted === undefined && !expiryChanged) return item;

    const finalQty = counted !== undefined ? counted : item.quantity;
    const diff = roundStock(finalQty - item.quantity);
    if (Math.abs(diff) > 0.0001) {
      changedLines.push({
        itemId: item.id,
        itemName: item.name,
        quantityChange: diff,
        enteredAmount: Math.abs(diff),
        enteredUnit: item.unit,
        previousStock: item.quantity,
        newStock: finalQty,
      });
    }
    // Leihgeräte: Mindestbestand = gezählter Bestand. Fehlt später eins, kommt es auf die Einkaufsliste.
    const minStock = item.isReturnable && counted !== undefined ? finalQty : item.minStock;
    return {
      ...item,
      quantity: finalQty,
      minStock,
      expiryDate:
        updatedExpiries && expiryCandidate !== undefined
          ? expiryCandidate || undefined
          : item.expiryDate,
      updatedAt:
        Math.abs(diff) > 0.0001 || expiryChanged || minStock !== item.minStock
          ? now
          : item.updatedAt,
    };
  });

  if (changedLines.length === 0) return { items: nextItems, transactions: state.transactions };

  const invTx: InventoryTransaction = {
    id: txId,
    timestamp: now,
    type: 'initial_inventory',
    personName,
    eventName: 'Inventur',
    note: note || 'Bestandszählung',
    status: 'completed',
    items: changedLines,
    synced: false,
  };
  return { items: nextItems, transactions: [invTx, ...state.transactions] };
}

/**
 * Was eine Rückgabe den Entnahmen angerechnet hat. Ältere Rückgaben haben das nicht gespeichert:
 * Dann gilt bei einer Rückgabe zu einer Entnahme genau diese, sonst die neuesten Entnahmen, bei
 * denen dieser Artikel als zurück vermerkt ist.
 */
function creditsOfReturn(target: InventoryTransaction, transactions: InventoryTransaction[]) {
  if (target.returnCredits) return target.returnCredits;
  const credits: ReturnCredit[] = [];
  for (const line of target.items) {
    let rest = Math.abs(line.quantityChange);
    const candidates = target.relatedTransactionId
      ? transactions.filter((t) => t.id === target.relatedTransactionId)
      : transactions.filter((t) => t.type === 'withdraw' && t.timestamp <= target.timestamp);
    for (const tx of candidates) {
      if (rest <= 0) break;
      const wl = tx.items.find((l) => l.itemId === line.itemId);
      const ret = wl?.returnedQuantity || 0;
      if (!wl || ret <= 0) continue;
      const take = roundStock(Math.min(ret, rest));
      credits.push({ withdrawalId: tx.id, itemId: line.itemId, quantity: take });
      rest = roundStock(rest - take);
    }
  }
  return credits;
}

/** Buchung stornieren: Bestand zurückrechnen und Buchung entfernen */
export function undoTransaction(
  state: InventoryState,
  txId: string,
  now: string,
): InventoryState | null {
  const target = state.transactions.find((t) => t.id === txId);
  if (!target) return null;
  const items = state.items.map((item) => {
    const line = target.items.find((l) => l.itemId === item.id);
    if (!line) return item;
    return {
      ...item,
      quantity: roundStock(Math.max(0, item.quantity - line.quantityChange)),
      updatedAt: now,
    };
  });

  let transactions = state.transactions.filter((t) => t.id !== txId);

  // Eine stornierte Rückgabe öffnet die Entnahmen wieder, denen sie angerechnet wurde
  if (target.type === 'return') {
    const credits = creditsOfReturn(target, transactions);
    const find = itemLookup(state.items);
    transactions = transactions.map((tx) => {
      const mine = credits.filter((c) => c.withdrawalId === tx.id);
      if (tx.type !== 'withdraw' || mine.length === 0) return tx;
      const lines = tx.items.map((line) => {
        const own = mine.filter((c) => c.itemId === line.itemId);
        if (own.length === 0) return line;
        const back = own.reduce((sum, c) => sum + c.quantity, 0);
        const next = {
          ...line,
          returnedQuantity: roundStock(Math.max(0, (line.returnedQuantity || 0) - back)),
        };
        if (own.some((c) => c.settled)) delete next.settled;
        return next;
      });
      const anything = lines.some((l) => (l.returnedQuantity || 0) > 0 || l.settled);
      const reopened = { ...tx, items: lines, status: 'partially_returned' as const };
      return {
        ...reopened,
        status: anything ? withdrawStatus(reopened, find) : ('open_loan' as const),
        synced: false,
      };
    });
  }

  return { items, transactions };
}

/** Artikel anlegen oder ändern. Eine Kiste gibt ihren Stellplatz an ihren Inhalt weiter. */
export function upsertItem(items: InventoryItem[], item: InventoryItem, now: string) {
  const parent = item.parentItemId ? items.find((p) => p.id === item.parentItemId) : undefined;
  const finalItem: InventoryItem = {
    ...item,
    location: parent ? parent.location || item.location : item.location,
  };
  const exists = items.some((i) => i.id === finalItem.id);
  const baseList = exists
    ? items.map((i) => (i.id === finalItem.id ? finalItem : i))
    : [...items, finalItem];
  return baseList.map((i) =>
    i.parentItemId === finalItem.id && i.location !== finalItem.location
      ? { ...i, location: finalItem.location, updatedAt: now }
      : i,
  );
}

/** Mehrere Artikel auf einmal anlegen oder ändern */
export function bulkUpsertItems(
  items: InventoryItem[],
  itemsToSave: InventoryItem[],
  now: string,
): InventoryItem[] {
  const nextMap = new Map<string, InventoryItem>();
  for (const existing of items) nextMap.set(existing.id, existing);
  for (const rawItem of itemsToSave) {
    const parent = rawItem.parentItemId
      ? nextMap.get(rawItem.parentItemId) || items.find((p) => p.id === rawItem.parentItemId)
      : undefined;
    nextMap.set(rawItem.id, {
      ...rawItem,
      location: parent ? parent.location || rawItem.location : rawItem.location,
      updatedAt: rawItem.updatedAt || now,
    });
  }
  return Array.from(nextMap.values()).map((i) => {
    if (!i.parentItemId) return i;
    const parent = nextMap.get(i.parentItemId);
    return parent && i.location !== parent.location
      ? { ...i, location: parent.location, updatedAt: now }
      : i;
  });
}

/** Ändert ein Feld eines Artikels */
export function patchItem(
  items: InventoryItem[],
  itemId: string,
  patch: Partial<InventoryItem>,
  now: string,
): InventoryItem[] {
  return items.map((i) => (i.id === itemId ? { ...i, ...patch, updatedAt: now } : i));
}

/** Stellplatz setzen, für die gewählten Artikel und alles in denselben Kisten */
export function bulkUpdateLocations(
  items: InventoryItem[],
  itemIds: string[],
  location: string | undefined,
  now: string,
): InventoryItem[] {
  const cleanLoc = location?.trim() ? location.trim() : undefined;
  const targetIds = new Set(itemIds);
  const rootParentIds = new Set<string>();
  for (const id of itemIds) {
    rootParentIds.add(items.find((i) => i.id === id)?.parentItemId || id);
  }
  return items.map((i) =>
    targetIds.has(i.id) ||
    rootParentIds.has(i.id) ||
    (i.parentItemId && rootParentIds.has(i.parentItemId))
      ? { ...i, location: cleanLoc, updatedAt: now }
      : i,
  );
}

/** Neue Artikel in eine Kiste legen */
export function addSubItems(
  items: InventoryItem[],
  parentItem: InventoryItem,
  newSubItems: InventoryItem[],
  now: string,
): InventoryItem[] {
  return [
    ...items,
    ...newSubItems.map((sub) => ({
      ...sub,
      parentItemId: parentItem.id,
      location: parentItem.location,
      updatedAt: now,
    })),
  ];
}

/** Artikel einer Kiste zuordnen oder aus ihr herausnehmen (parentItem = null) */
export function assignItemsToParent(
  items: InventoryItem[],
  itemIds: string[],
  parentItem: InventoryItem | null,
  now: string,
): InventoryItem[] {
  const idSet = new Set(itemIds);
  return items.map((i) =>
    idSet.has(i.id) && (!parentItem || i.id !== parentItem.id)
      ? {
          ...i,
          parentItemId: parentItem ? parentItem.id : undefined,
          location: parentItem ? parentItem.location || i.location : i.location,
          updatedAt: now,
        }
      : i,
  );
}

/** Artikel löschen. Was in ihm lag, bleibt ohne Kiste übrig. */
export function deleteItem(items: InventoryItem[], itemId: string, now: string): InventoryItem[] {
  return items
    .filter((i) => i.id !== itemId)
    .map((i) =>
      i.parentItemId === itemId ? { ...i, parentItemId: undefined, updatedAt: now } : i,
    );
}

/**
 * Übernimmt den Stand vom Server, ohne Änderungen zu verlieren, die auf dem Gerät gemacht wurden,
 * während der Abgleich lief. `snapshot` ist der Stand beim Start des Abgleichs, `latest` der jetzige.
 * Was seitdem geändert, neu angelegt oder gelöscht wurde, gewinnt gegen den Server.
 */
export function mergeAfterPull<T extends { id: string }>(
  snapshot: T[],
  latest: T[],
  remote: T[],
  /** Was auf dem Gerät noch nicht hochgeladen ist, bleibt immer (z. B. abgelehnte Buchungen) */
  keepLocal?: (x: T) => boolean,
): T[] {
  if (keepLocal) {
    // Ausstehendes vom Gerät ersetzt die Server-Fassung oder kommt dazu
    const pending = new Map(latest.filter(keepLocal).map((x) => [x.id, x]));
    const merged = mergeAfterPull(snapshot, latest, remote).map((x) => pending.get(x.id) ?? x);
    const mergedIds = new Set(merged.map((x) => x.id));
    return merged.concat([...pending.values()].filter((x) => !mergedIds.has(x.id)));
  }
  if (snapshot === latest) return remote;
  const before = new Map(snapshot.map((x) => [x.id, x]));
  const now = new Map(latest.map((x) => [x.id, x]));
  const result: T[] = [];
  const seen = new Set<string>();
  for (const r of remote) {
    seen.add(r.id);
    const old = before.get(r.id);
    const cur = now.get(r.id);
    if (old && !cur) continue; // inzwischen auf dem Gerät gelöscht
    result.push(cur && cur !== old ? cur : r);
  }
  // Inzwischen neu angelegt oder geändert, aber noch nicht auf dem Server
  for (const cur of latest) {
    if (!seen.has(cur.id) && cur !== before.get(cur.id)) result.push(cur);
  }
  return result;
}

/**
 * Nach dem Hochladen gelten nur genau die hochgeladenen Buchungen als abgeglichen. Wurde eine Buchung
 * währenddessen geändert oder neu angelegt, bleibt sie offen und geht beim nächsten Mal mit.
 */
/**
 * Übernimmt das Ergebnis eines Hochladens: Angekommene Buchungen gelten als abgeglichen, abgelehnte
 * behalten ihren Grund, bis sie doch ankommen.
 */
export function applyPushResult(
  current: InventoryTransaction[],
  pushed: InventoryTransaction[],
  rejected: Map<string, string>,
): InventoryTransaction[] {
  const pushedSet = new Set(pushed);
  return current.map((t) => {
    if (pushedSet.has(t) && !t.synced) {
      const next: InventoryTransaction = { ...t, synced: true };
      delete next.syncError;
      return next;
    }
    const reason = rejected.get(t.id);
    if (reason !== undefined && !t.synced && t.syncError !== reason)
      return { ...t, syncError: reason };
    return t;
  });
}

/** Buchungen, neueste zuerst */
export function sortByNewest(transactions: InventoryTransaction[]): InventoryTransaction[] {
  return [...transactions].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );
}

export function markPushedAsSynced(
  current: InventoryTransaction[],
  pushed: InventoryTransaction[],
): InventoryTransaction[] {
  const pushedSet = new Set(pushed);
  return current.map((t) => (pushedSet.has(t) && !t.synced ? { ...t, synced: true } : t));
}
