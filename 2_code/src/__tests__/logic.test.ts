import { describe, expect, it } from 'vitest';
import {
  applyBooking,
  applyInventoryCount,
  bulkUpdateLocations,
  deleteItem,
  InventoryState,
  isWithdrawalOpen,
  lineReturnInfo,
  openBorrowedByItem,
  planLogbookCut,
  markPushedAsSynced,
  mergeAfterPull,
  undoTransaction,
  upsertItem,
} from '../logic/inventory';
import { mergeRemoteConfig } from '../logic/config';
import { MEMBER_ITEM_FIELDS, planItemPush } from '../logic/syncPlan';
import { allowedTabs } from '../logic/permissions';
import { DEFAULT_MEMBER_PERMISSIONS, DEFAULT_SETTINGS } from '../data/defaultData';
import type { InventoryItem, InventoryTransaction } from '../types';
import type { CloudConfigPayload } from '../utils/pocketbaseSync';

const NOW = '2026-12-04T12:00:00.000Z';

function item(id: string, quantity: number, extra: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id,
    name: id,
    category: 'equipment',
    unit: 'Stück',
    allowFractions: false,
    isReturnable: true,
    quantity,
    minStock: 0,
    aliases: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  };
}

const bier = item('bier', 3, {
  category: 'drinks_food',
  unit: 'Kiste',
  subUnit: 'Flasche',
  subUnitsPerUnit: 20,
  allowFractions: true,
  isReturnable: false,
});

function book(
  state: InventoryState,
  mode: 'withdraw' | 'return' | 'restock',
  entries: object[],
  id: string,
  extra = {},
) {
  return applyBooking(state, { mode, entries: entries as never, ...extra }, NOW, id);
}

describe('Buchen', () => {
  it('entnimmt nie mehr, als im Keller ist', () => {
    const next = book(
      { items: [item('tisch', 2)], transactions: [] },
      'withdraw',
      [{ itemId: 'tisch', amount: 5, unit: 'Stück' }],
      'tx1',
    );
    expect(next.items[0].quantity).toBe(0);
    expect(next.transactions[0].items[0].quantityChange).toBe(-2);
    expect(next.transactions[0].status).toBe('open_loan');
  });

  it('rechnet Flaschen in Kisten um', () => {
    const next = book(
      { items: [bier], transactions: [] },
      'withdraw',
      [{ itemId: 'bier', amount: 10, unit: 'Flasche' }],
      'tx1',
    );
    expect(next.items[0].quantity).toBe(2.5);
    expect(next.transactions[0].items[0].enteredAmount).toBe(10);
  });

  it('legt ohne passende Menge keine leere Buchung an', () => {
    const state = { items: [item('tisch', 0)], transactions: [] };
    const next = book(state, 'withdraw', [{ itemId: 'tisch', amount: 1, unit: 'Stück' }], 'tx1');
    expect(next.transactions).toHaveLength(0);
  });

  it('nimmt nur so viel zurück, wie entnommen wurde, und rechnet die älteste Entnahme zuerst an', () => {
    let state: InventoryState = { items: [item('tisch', 5)], transactions: [] };
    state = book(state, 'withdraw', [{ itemId: 'tisch', amount: 2, unit: 'Stück' }], 'alt');
    state = book(state, 'withdraw', [{ itemId: 'tisch', amount: 2, unit: 'Stück' }], 'neu');
    state = book(state, 'return', [{ itemId: 'tisch', amount: 9, unit: 'Stück' }], 'rueck');

    expect(state.items[0].quantity).toBe(5);
    const byId = (id: string) => state.transactions.find((t) => t.id === id)!;
    expect(byId('rueck').items[0].quantityChange).toBe(4);
    expect(byId('alt').status).toBe('completed');
    expect(byId('neu').status).toBe('completed');
  });

  it('teilweise Rückgabe lässt die Entnahme offen', () => {
    let state: InventoryState = { items: [item('tisch', 5)], transactions: [] };
    state = book(state, 'withdraw', [{ itemId: 'tisch', amount: 3, unit: 'Stück' }], 'ent');
    state = book(state, 'return', [{ itemId: 'tisch', amount: 1, unit: 'Stück' }], 'rueck');
    const ent = state.transactions.find((t) => t.id === 'ent')!;
    expect(ent.status).toBe('partially_returned');
    expect(ent.items[0].returnedQuantity).toBe(1);
    expect(ent.synced).toBe(false);
  });

  it('Rückgabe zu einer bestimmten Entnahme schließt genau diese ab', () => {
    let state: InventoryState = { items: [item('tisch', 5)], transactions: [] };
    state = book(state, 'withdraw', [{ itemId: 'tisch', amount: 2, unit: 'Stück' }], 'a');
    state = book(state, 'withdraw', [{ itemId: 'tisch', amount: 2, unit: 'Stück' }], 'b');
    state = book(state, 'return', [{ itemId: 'tisch', amount: 2, unit: 'Stück' }], 'r', {
      relatedTransactionId: 'b',
    });
    expect(state.transactions.find((t) => t.id === 'b')!.status).toBe('completed');
    expect(state.transactions.find((t) => t.id === 'a')!.status).toBe('open_loan');
  });

  it('Event-Rückgabe ohne Leihgeräte lässt die Entnahme offen, Getränke gelten als verbraucht', () => {
    let state: InventoryState = { items: [item('rollup', 1), bier], transactions: [] };
    state = book(
      state,
      'withdraw',
      [
        { itemId: 'rollup', amount: 1, unit: 'Stück' },
        { itemId: 'bier', amount: 1, unit: 'Kiste' },
      ],
      'event',
    );
    // Nur Bier zurück, das Rollup nicht
    state = book(state, 'return', [{ itemId: 'bier', amount: 5, unit: 'Flasche' }], 'r', {
      relatedTransactionId: 'event',
    });
    const ev = state.transactions.find((t) => t.id === 'event')!;
    expect(ev.status).toBe('partially_returned');
    expect(openBorrowedByItem(state.transactions, state.items)).toEqual({ rollup: 1 });
    const [rollupLine, bierLine] = ev.items;
    expect(lineReturnInfo(ev, rollupLine, state.items[0]).state).toBe('open');
    expect(lineReturnInfo(ev, bierLine, state.items[1])).toEqual({
      state: 'consumed',
      returned: 0.25,
      open: 0.75,
    });

    // Rollup später zurück: jetzt abgeschlossen
    state = book(state, 'return', [{ itemId: 'rollup', amount: 1, unit: 'Stück' }], 'r2', {
      relatedTransactionId: 'event',
    });
    const done = state.transactions.find((t) => t.id === 'event')!;
    expect(done.status).toBe('completed');
    expect(lineReturnInfo(done, done.items[0], state.items[0]).state).toBe('returned');
  });

  it('Stornieren einer Event-Rückgabe öffnet die Entnahme wieder', () => {
    let state: InventoryState = { items: [item('rollup', 1), bier], transactions: [] };
    state = book(
      state,
      'withdraw',
      [
        { itemId: 'rollup', amount: 1, unit: 'Stück' },
        { itemId: 'bier', amount: 1, unit: 'Kiste' },
      ],
      'event',
    );
    const afterWithdraw = state;
    state = book(
      state,
      'return',
      [
        { itemId: 'rollup', amount: 1, unit: 'Stück' },
        { itemId: 'bier', amount: 5, unit: 'Flasche' },
      ],
      'r',
      { relatedTransactionId: 'event' },
    );
    expect(state.transactions.find((t) => t.id === 'event')!.status).toBe('completed');

    const undone = undoTransaction(state, 'r', NOW)!;
    const ev = undone.transactions.find((t) => t.id === 'event')!;
    expect(ev.status).toBe('open_loan');
    expect(ev.items.map((l) => [l.returnedQuantity, l.settled])).toEqual([
      [0, undefined],
      [0, undefined],
    ]);
    expect(ev.synced).toBe(false);
    expect(undone.items.map((i) => i.quantity)).toEqual(afterWithdraw.items.map((i) => i.quantity));
    expect(openBorrowedByItem(undone.transactions, undone.items)).toEqual({ rollup: 1, bier: 1 });
  });

  it('Stornieren einer freien Rückgabe nimmt die Anrechnung zurück', () => {
    let state: InventoryState = { items: [item('tisch', 5)], transactions: [] };
    state = book(state, 'withdraw', [{ itemId: 'tisch', amount: 3, unit: 'Stück' }], 'ent');
    state = book(state, 'return', [{ itemId: 'tisch', amount: 1, unit: 'Stück' }], 'r1');
    state = book(state, 'return', [{ itemId: 'tisch', amount: 2, unit: 'Stück' }], 'r2');
    expect(state.transactions.find((t) => t.id === 'ent')!.status).toBe('completed');
    const undone = undoTransaction(state, 'r2', NOW)!;
    const ent = undone.transactions.find((t) => t.id === 'ent')!;
    expect(ent.status).toBe('partially_returned');
    expect(ent.items[0].returnedQuantity).toBe(1);
  });

  it('Stornieren einer alten Rückgabe ohne gespeicherte Anrechnung', () => {
    const withdrawal: InventoryTransaction = {
      id: 'ent',
      timestamp: '2026-11-01T10:00:00.000Z',
      type: 'withdraw',
      status: 'completed',
      synced: true,
      items: [
        {
          itemId: 'tisch',
          itemName: 'tisch',
          quantityChange: -2,
          enteredAmount: 2,
          enteredUnit: 'Stück',
          previousStock: 2,
          newStock: 0,
          returnedQuantity: 2,
        },
      ],
    };
    const ret: InventoryTransaction = {
      id: 'r',
      timestamp: '2026-11-02T10:00:00.000Z',
      type: 'return',
      status: 'completed',
      relatedTransactionId: 'ent',
      synced: true,
      items: [{ ...withdrawal.items[0], quantityChange: 2, returnedQuantity: undefined }],
    };
    const undone = undoTransaction(
      { items: [item('tisch', 2)], transactions: [ret, withdrawal] },
      'r',
      NOW,
    )!;
    expect(undone.transactions[0].status).toBe('open_loan');
    expect(undone.transactions[0].items[0].returnedQuantity).toBe(0);
    expect(undone.items[0].quantity).toBe(0);
  });

  it('Logbuch abschließen behält nur Offenes und die Rückgaben dazu', () => {
    let state: InventoryState = { items: [item('tisch', 5), item('rollup', 1)], transactions: [] };
    state = book(state, 'withdraw', [{ itemId: 'tisch', amount: 2, unit: 'Stück' }], 'erledigt');
    state = book(state, 'return', [{ itemId: 'tisch', amount: 2, unit: 'Stück' }], 'r1');
    state = book(
      state,
      'withdraw',
      [
        { itemId: 'tisch', amount: 2, unit: 'Stück' },
        { itemId: 'rollup', amount: 1, unit: 'Stück' },
      ],
      'offen',
    );
    state = book(state, 'return', [{ itemId: 'tisch', amount: 2, unit: 'Stück' }], 'r2', {
      relatedTransactionId: 'offen',
    });
    state = book(state, 'restock', [{ itemId: 'tisch', amount: 1, unit: 'Stück' }], 'kauf');
    const synced = state.transactions.map((t) => ({ ...t, synced: t.id !== 'kauf' }));
    const { keep, remove } = planLogbookCut(synced, state.items);
    expect(keep.map((t) => t.id).sort()).toEqual(['kauf', 'offen', 'r2']);
    expect(remove.map((t) => t.id).sort()).toEqual(['erledigt', 'r1']);
  });

  it('zeigt bei früher zu früh abgeschlossenen Entnahmen die fehlenden Leihgeräte', () => {
    const old: InventoryTransaction = {
      id: 'alt',
      timestamp: NOW,
      type: 'withdraw',
      status: 'completed',
      synced: true,
      items: [
        {
          itemId: 'rollup',
          itemName: 'Rollup',
          quantityChange: -1,
          enteredAmount: 1,
          enteredUnit: 'Stück',
          previousStock: 1,
          newStock: 0,
          returnedQuantity: 0,
        },
      ],
    };
    expect(lineReturnInfo(old, old.items[0], item('rollup', 0))).toEqual({
      state: 'missing',
      returned: 0,
      open: 1,
    });
    expect(lineReturnInfo(old, old.items[0], { ...bier, id: 'rollup' }).state).toBe('consumed');

    // Wird das Rollup jetzt zurückgegeben, rechnet die App es dieser Entnahme an
    let state: InventoryState = { items: [item('rollup', 0)], transactions: [old] };
    expect(isWithdrawalOpen(old, state.items)).toBe(true);
    state = book(state, 'return', [{ itemId: 'rollup', amount: 3, unit: 'Stück' }], 'r');
    expect(state.items[0].quantity).toBe(1);
    const after = state.transactions.find((t) => t.id === 'alt')!;
    expect(after.items[0].returnedQuantity).toBe(1);
    expect(isWithdrawalOpen(after, state.items)).toBe(false);
  });

  it('Befüllen übernimmt das Ablaufdatum', () => {
    const next = book(
      { items: [bier], transactions: [] },
      'restock',
      [{ itemId: 'bier', amount: 2, unit: 'Kiste', expiryDate: '2027-05-01' }],
      'tx1',
    );
    expect(next.items[0].quantity).toBe(5);
    expect(next.items[0].expiryDate).toBe('2027-05-01');
    expect(next.transactions[0].status).toBe('completed');
  });

  it('Stornieren rechnet den Bestand zurück und entfernt die Buchung', () => {
    const booked = book(
      { items: [item('tisch', 5)], transactions: [] },
      'withdraw',
      [{ itemId: 'tisch', amount: 2, unit: 'Stück' }],
      'tx1',
    );
    const undone = undoTransaction(booked, 'tx1', NOW)!;
    expect(undone.items[0].quantity).toBe(5);
    expect(undone.transactions).toHaveLength(0);
    expect(undoTransaction(booked, 'gibt-es-nicht', NOW)).toBeNull();
  });
});

describe('Bestandszählung', () => {
  it('bucht nur Unterschiede und ändert sonst nichts', () => {
    const state = {
      items: [item('a', 3, { isReturnable: false }), item('b', 4, { isReturnable: false })],
      transactions: [],
    };
    const next = applyInventoryCount(state, { a: 5, b: 4 }, undefined, undefined, NOW, 'inv');
    expect(next.items.map((i) => i.quantity)).toEqual([5, 4]);
    expect(next.items[1].updatedAt).toBe(state.items[1].updatedAt);
    expect(next.transactions[0].items).toHaveLength(1);
    expect(next.transactions[0].items[0].quantityChange).toBe(2);
  });

  it('Leihgeräte: Mindestbestand wird der gezählte Bestand', () => {
    const state = { items: [item('tisch', 3, { minStock: 1 })], transactions: [] };
    const next = applyInventoryCount(state, { tisch: 6 }, undefined, undefined, NOW, 'inv', 'Eva');
    expect(next.items[0].minStock).toBe(6);
    expect(next.transactions[0].personName).toBe('Eva');
  });

  it('ohne Unterschied entsteht keine Buchung', () => {
    const state = { items: [item('a', 3)], transactions: [] };
    expect(
      applyInventoryCount(state, { a: 3 }, undefined, undefined, NOW, 'inv').transactions,
    ).toHaveLength(0);
  });
});

describe('Artikel und Kisten', () => {
  it('eine Kiste gibt ihren Stellplatz an den Inhalt weiter', () => {
    const items = [
      item('kiste', 1, { location: 'A' }),
      item('kabel', 1, { parentItemId: 'kiste', location: 'A' }),
    ];
    const next = upsertItem(items, { ...items[0], location: 'B' }, NOW);
    expect(next.find((i) => i.id === 'kabel')!.location).toBe('B');
  });

  it('Stellplatz für einen Inhalt ändert die ganze Kiste', () => {
    const items = [
      item('kiste', 1),
      item('kabel', 1, { parentItemId: 'kiste' }),
      item('anderes', 1),
    ];
    const next = bulkUpdateLocations(items, ['kabel'], '  C  ', NOW);
    expect(next.map((i) => i.location)).toEqual(['C', 'C', undefined]);
  });

  it('beim Löschen einer Kiste bleibt der Inhalt erhalten', () => {
    const items = [item('kiste', 1), item('kabel', 1, { parentItemId: 'kiste' })];
    const next = deleteItem(items, 'kiste', NOW);
    expect(next).toHaveLength(1);
    expect(next[0].parentItemId).toBeUndefined();
  });
});

describe('Abgleich mit dem Server', () => {
  const a = item('a', 1);
  const b = item('b', 2);

  it('ohne Änderung auf dem Gerät gilt der Server', () => {
    const snapshot = [a, b];
    const remote = [item('a', 7)];
    expect(mergeAfterPull(snapshot, snapshot, remote)).toBe(remote);
  });

  it('behält, was während des Abgleichs auf dem Gerät geändert, angelegt oder gelöscht wurde', () => {
    const snapshot = [a, b];
    const changedA = { ...a, quantity: 0 };
    const created = item('neu', 1);
    const latest = [changedA, created]; // b wurde gelöscht
    const remote = [item('a', 7), item('b', 2), item('c', 3)];
    const merged = mergeAfterPull(snapshot, latest, remote);
    expect(merged.map((x) => x.id)).toEqual(['a', 'c', 'neu']);
    expect(merged[0]).toBe(changedA);
  });

  it('markiert nur die hochgeladenen Buchungen als abgeglichen', () => {
    const tx = (id: string): InventoryTransaction => ({
      id,
      timestamp: NOW,
      type: 'withdraw',
      status: 'open_loan',
      items: [],
      synced: false,
    });
    const pushed = [tx('alt')];
    const later = tx('neu');
    const result = markPushedAsSynced([later, pushed[0]], pushed);
    expect(result.map((t) => t.synced)).toEqual([false, true]);
  });

  it('übernimmt die Einstellungen vom Server und ergänzt eigene Kategorien vom Gerät', () => {
    const remote: CloudConfigPayload = {
      clubName: 'Keller',
      categories: DEFAULT_SETTINGS.categories,
      commonEvents: [],
      memberPermissions: { ...DEFAULT_MEMBER_PERMISSIONS, canBook: false },
      updatedAt: NOW,
    };
    const ownCategory = {
      id: 'deko',
      label: 'Deko',
      shortLabel: 'Deko',
      description: '',
      color: 'violet',
    };
    const current = {
      ...DEFAULT_SETTINGS,
      categories: [...DEFAULT_SETTINGS.categories, ownCategory],
    };
    const merged = mergeRemoteConfig(current as never, remote, []);
    expect(merged.settings.clubName).toBe('Keller');
    expect(merged.settings.memberPermissions?.canBook).toBe(false);
    expect(merged.settings.categories.some((c) => c.id === 'deko')).toBe(true);
    expect(merged.needsPush).toBe(true);
  });

  it('bringt „Lebensmittel“ nicht doppelt zurück', () => {
    const own = {
      id: 'cat-lebensmittel',
      label: 'Lebensmittel',
      shortLabel: 'Lebensmittel',
      description: '',
      color: 'violet',
    };
    const remote = {
      clubName: 'Keller',
      categories: [...DEFAULT_SETTINGS.categories.filter((c) => c.id !== 'spices_kitchen'), own],
      commonEvents: [],
      updatedAt: NOW,
    } as CloudConfigPayload;
    // Ein neues Gerät kennt nur die mitgelieferten Kategorien
    const merged = mergeRemoteConfig(DEFAULT_SETTINGS, remote, []);
    expect(merged.settings.categories.filter((c) => c.label === 'Lebensmittel')).toEqual([own]);
    expect(merged.needsPush).toBe(false);

    // Alte Küchen-Kategorie neben einer eigenen „Lebensmittel“: wird nicht gleich umbenannt
    const old = { ...own, id: 'spices_kitchen', label: 'Küche, Gewürze & Zutaten' };
    const both = mergeRemoteConfig(
      DEFAULT_SETTINGS,
      { ...remote, categories: [old, own] } as CloudConfigPayload,
      [],
    );
    expect(both.settings.categories.map((c) => c.label)).toEqual([old.label, own.label]);
  });

  it('merkt sich gelöschte Kategorien', () => {
    const deko = {
      id: 'deko',
      label: 'Deko',
      shortLabel: 'Deko',
      description: '',
      color: 'violet',
    };
    const remote = {
      clubName: 'Keller',
      categories: DEFAULT_SETTINGS.categories,
      deletedCategoryIds: ['deko'],
      commonEvents: [],
      updatedAt: NOW,
    } as CloudConfigPayload;
    const merged = mergeRemoteConfig(
      { ...DEFAULT_SETTINGS, categories: [...DEFAULT_SETTINGS.categories, deko] } as never,
      remote,
      [],
    );
    expect(merged.settings.categories.some((c) => c.id === 'deko')).toBe(false);
    expect(merged.settings.deletedCategoryIds).toEqual(['deko']);
  });

  it('lädt hoch, wenn auf dem Server noch alte Passwörter in den Einstellungen stehen', () => {
    const remote = {
      clubName: 'Keller',
      categories: DEFAULT_SETTINGS.categories,
      commonEvents: [],
      updatedAt: NOW,
      adminPassword: 'alt',
    } as CloudConfigPayload;
    const merged = mergeRemoteConfig(DEFAULT_SETTINGS, remote, []);
    expect(merged.needsPush).toBe(true);
    expect('adminPassword' in merged.settings).toBe(false);
  });
});

describe('Bereiche je nach Rechten', () => {
  it('zeigt Mitgliedern ohne Rechte nur das Erlaubte', () => {
    const none = Object.fromEntries(
      Object.keys(DEFAULT_MEMBER_PERMISSIONS).map((k) => [k, false]),
    ) as unknown as typeof DEFAULT_MEMBER_PERMISSIONS;
    expect(allowedTabs(none, false)).toEqual([]);
    expect(allowedTabs({ ...none, canViewHistory: true }, false)).toEqual(['history']);
    expect(allowedTabs(none, true)).toEqual(['inventory', 'admin']);
    expect(allowedTabs({ ...none, canDoInitialInventory: true }, false)).toEqual(['inventory']);
  });
});

describe('Hochladen ohne fremde Buchungen zu überschreiben', () => {
  const id = (x: string) => `pb_${x}`;
  const tx = (
    txId: string,
    type: InventoryTransaction['type'],
    itemId: string,
    change: number,
  ): InventoryTransaction => ({
    id: txId,
    timestamp: NOW,
    type,
    status: 'completed',
    items: [
      {
        itemId,
        itemName: itemId,
        quantityChange: change,
        enteredAmount: Math.abs(change),
        enteredUnit: 'Stück',
        previousStock: 0,
        newStock: 0,
      },
    ],
    synced: false,
  });

  it('rechnet eine Offline-Entnahme auf den aktuellen Server-Bestand', () => {
    // Auf dem Handy waren 10, es wurden 2 entnommen (lokal 8). Inzwischen hat jemand anderer
    // 5 entnommen, der Server hat 5. Richtig ist 3, nicht 8.
    const local = [item('bier', 8, { updatedAt: NOW })];
    const server = new Map([
      [
        id('bier'),
        {
          quantity: 5,
          updatedAt: '2026-12-04T11:00:00.000Z',
          payload: item('bier', 5, { name: 'Bier neu' }),
        },
      ],
    ]);
    const plan = planItemPush(local, server, [tx('t1', 'withdraw', 'bier', -2)], new Set(), id);
    expect(plan).toHaveLength(1);
    expect(plan[0].quantity).toBe(3);
    expect(plan[0].name).toBe('Bier neu');
  });

  it('zählt eine Buchung, die der Server schon kennt, nicht noch einmal', () => {
    const local = [item('bier', 8, { updatedAt: NOW })];
    const server = new Map([[id('bier'), { quantity: 8, updatedAt: NOW, payload: null }]]);
    const plan = planItemPush(
      local,
      server,
      [tx('t1', 'withdraw', 'bier', -2)],
      new Set([id('t1')]),
      id,
    );
    expect(plan).toHaveLength(0);
  });

  it('lädt unveränderte, ältere Artikel nicht hoch', () => {
    const local = [item('alt', 10, { updatedAt: '2026-01-01T00:00:00.000Z' })];
    const server = new Map([[id('alt'), { quantity: 3, updatedAt: '2026-06-01T00:00:00.000Z' }]]);
    expect(planItemPush(local, server, [], new Set(), id)).toHaveLength(0);
  });

  it('lädt neue Artikel und neuere Bearbeitungen hoch', () => {
    const local = [item('neu', 1), item('bearbeitet', 2, { updatedAt: NOW })];
    const server = new Map([
      [id('bearbeitet'), { quantity: 2, updatedAt: '2026-01-01T00:00:00.000Z' }],
    ]);
    expect(planItemPush(local, server, [], new Set(), id).map((i) => i.id)).toEqual([
      'neu',
      'bearbeitet',
    ]);
  });

  it('eine Zählung setzt den Bestand fest', () => {
    const local = [item('bier', 12, { updatedAt: NOW })];
    const server = new Map([[id('bier'), { quantity: 5, updatedAt: NOW }]]);
    const plan = planItemPush(
      local,
      server,
      [tx('inv', 'initial_inventory', 'bier', 7)],
      new Set(),
      id,
    );
    expect(plan[0].quantity).toBe(12);
  });

  it('übernimmt beim Befüllen das neue Ablaufdatum', () => {
    const local = [item('milch', 4, { updatedAt: NOW, expiryDate: '2027-01-01' })];
    const server = new Map([
      [
        id('milch'),
        {
          quantity: 1,
          updatedAt: '2026-01-01T00:00:00.000Z',
          payload: item('milch', 1, { expiryDate: '2026-12-10' }),
        },
      ],
    ]);
    const plan = planItemPush(local, server, [tx('r', 'restock', 'milch', 3)], new Set(), id);
    expect(plan[0].quantity).toBe(4);
    expect(plan[0].expiryDate).toBe('2027-01-01');
  });
});

describe('Hochladen als Mitglied', () => {
  const id = (x: string) => `pb_${x}`;
  it('ändert nur erlaubte Felder und legt keine Artikel an', () => {
    const local = [
      item('tisch', 4, { name: 'Alter Name', location: 'B2', updatedAt: NOW }),
      item('neu', 1, { updatedAt: NOW }),
    ];
    const server = new Map([
      [
        id('tisch'),
        {
          quantity: 4,
          updatedAt: '2026-01-01T00:00:00.000Z',
          payload: item('tisch', 4, { name: 'Neuer Name' }),
        },
      ],
    ]);
    const plan = planItemPush(local, server, [], new Set(), id, MEMBER_ITEM_FIELDS);
    expect(plan).toHaveLength(1);
    expect(plan[0].name).toBe('Neuer Name');
    expect(plan[0].location).toBe('B2');
  });
});
