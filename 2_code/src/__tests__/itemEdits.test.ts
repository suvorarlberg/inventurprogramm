import { describe, expect, it } from 'vitest';
import type { InventoryItem, InventoryTransaction } from '../types';
import {
  applyEdits,
  editsOfDeletedItems,
  followQuantity,
  recordEdits,
  withoutEdits,
} from '../logic/itemEdits';
import { MEMBER_ITEM_FIELDS, planItemPush } from '../logic/syncPlan';

const OLD = '2026-01-01T00:00:00.000Z';
const EDIT = '2026-01-02T00:00:00.000Z';
const NEWER = '2026-01-03T00:00:00.000Z';

const item = (id: string, extra: Partial<InventoryItem> = {}): InventoryItem => ({
  id,
  name: id,
  category: 'consumables',
  unit: 'Stück',
  allowFractions: false,
  isReturnable: false,
  quantity: 10,
  minStock: 0,
  aliases: [],
  updatedAt: OLD,
  ...extra,
});
const row = (it: InventoryItem) =>
  new Map([[it.id, { quantity: it.quantity, updatedAt: it.updatedAt, payload: it }]]);
const same = (id: string) => id;
const withdraw = (amount: number): InventoryTransaction => ({
  id: 'tx',
  timestamp: EDIT,
  type: 'withdraw',
  status: 'completed',
  synced: false,
  items: [
    {
      itemId: 'milch',
      itemName: 'milch',
      quantityChange: -amount,
      enteredAmount: amount,
      enteredUnit: 'Stück',
      previousStock: 0,
      newStock: 0,
    },
  ],
});

describe('Änderungen an Artikeln ohne Empfang', () => {
  const before = [item('milch')];
  const after = [item('milch', { expiryDate: '2027-06-06', updatedAt: EDIT })];
  const edits = recordEdits({}, before, after, EDIT);

  it('merkt sich nur die geänderten Felder', () => {
    expect(edits.milch.fields).toEqual({ expiryDate: '2027-06-06' });
  });

  it('lässt ein MHD beim Abholen eines älteren Standes stehen', () => {
    const merged = applyEdits([item('milch', { quantity: 4 })], edits);
    expect(merged[0]).toMatchObject({ expiryDate: '2027-06-06', quantity: 4 });
  });

  it('entfernt ein MHD auch nach einem Neustart', () => {
    const removed = recordEdits({}, after, [item('milch', { updatedAt: NEWER })], NEWER);
    const restored = JSON.parse(JSON.stringify(removed));
    expect(applyEdits(after, restored)[0].expiryDate).toBeUndefined();
  });

  it('überschreibt beim Hochladen nicht den Bestand, den andere gebucht haben', () => {
    const server = row(item('milch', { quantity: 3, updatedAt: NEWER }));
    const plan = planItemPush(after, server, [], new Set(), same, MEMBER_ITEM_FIELDS, false, edits);
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({ quantity: 3, expiryDate: '2027-06-06', updatedAt: NEWER });
  });

  it('lädt MHD und Buchung desselben Artikels zusammen hoch', () => {
    const plan = planItemPush(
      [item('milch', { quantity: 8, expiryDate: '2027-06-06', updatedAt: EDIT })],
      row(item('milch', { quantity: 7 })),
      [withdraw(2)],
      new Set(),
      same,
      undefined,
      false,
      edits,
    );
    expect(plan[0]).toMatchObject({ quantity: 5, expiryDate: '2027-06-06' });
  });

  it('zählt eine Buchung nach einer Bestandsänderung von Hand nur einmal', () => {
    const changed = [item('milch', { quantity: 5 })];
    const booked = [item('milch', { quantity: 3 })];
    const byHand = followQuantity(recordEdits({}, before, changed, EDIT), booked);
    const plan = planItemPush(
      booked,
      row(before[0]),
      [withdraw(2)],
      new Set(),
      same,
      undefined,
      false,
      byHand,
    );
    expect(plan[0].quantity).toBe(3);
  });

  it('behält neue Artikel und vergisst gelöschte', () => {
    const created = recordEdits({}, before, [...before, item('brot')], EDIT);
    expect(applyEdits(before, created).map((i) => i.id)).toEqual(['brot', 'milch']);
    expect(recordEdits(created, [...before, item('brot')], before, NEWER)).toEqual({});
    expect(Object.keys(editsOfDeletedItems(edits, []))).toEqual(['milch']);
    expect(editsOfDeletedItems(created, [])).toEqual({});
  });

  it('lässt offen, was während des Hochladens noch einmal geändert wurde', () => {
    const again = recordEdits(edits, after, [item('milch', { expiryDate: '2028-01-01' })], NEWER);
    expect(withoutEdits(again, edits)).toEqual(again);
    expect(withoutEdits(edits, edits)).toEqual({});
  });
});
