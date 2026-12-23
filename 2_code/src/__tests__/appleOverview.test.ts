import { describe, expect, it } from 'vitest';
import { buildOverview, buildReminders } from '../logic/appleOverview';
import type { InventoryItem, InventoryTransaction } from '../types';

const NOW = new Date(2026, 11, 23, 12, 0);
const ANNA = { id: 'anna', name: 'Anna Beispiel' };

function item(id: string, extra: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id,
    name: id,
    category: 'x',
    unit: 'Stück',
    allowFractions: false,
    isReturnable: false,
    quantity: 5,
    minStock: 0,
    aliases: [],
    updatedAt: '',
    ...extra,
  };
}

function withdrawal(itemId: string, extra: Partial<InventoryTransaction> = {}) {
  return {
    id: `tx-${itemId}`,
    timestamp: new Date(2026, 11, 22, 20, 0).toISOString(),
    type: 'withdraw',
    personName: ANNA.name,
    createdBy: ANNA.id,
    status: 'open_loan',
    synced: true,
    items: [
      {
        itemId,
        itemName: itemId,
        quantityChange: -2,
        enteredAmount: 2,
        enteredUnit: 'Stück',
        previousStock: 5,
        newStock: 3,
      },
    ],
    ...extra,
  } as InventoryTransaction;
}

describe('Widget', () => {
  it('zeigt knappe Artikel und offene Leihgeräte, aber keine Personen', () => {
    const items = [
      item('Becher', { quantity: 1, minStock: 3 }),
      item('Servietten'),
      item('Beamer', { isReturnable: true, quantity: 3, minStock: 5 }),
    ];
    const overview = buildOverview(items, [withdrawal('Beamer'), withdrawal('Servietten')], NOW);
    expect(overview.low).toEqual([{ name: 'Becher', amount: '1 Stück' }]);
    expect(overview.loans).toEqual([{ name: 'Beamer', amount: '2 Stück' }]);
    expect(JSON.stringify(overview)).not.toContain('Anna');
  });

  it('fasst Flaschengrößen eines Getränks zusammen', () => {
    const group = { drinkGroupId: 'c', drinkGroupName: 'Cola', drinkGroupMinLiters: 30 };
    const items = [
      item('Cola 1,5', { ...group, quantity: 2, litersPerBottle: 1.5 }),
      item('Cola 2', { ...group, quantity: 1, litersPerBottle: 2 }),
    ];
    const overview = buildOverview(items, [], NOW);
    expect(overview.lowCount).toBe(1);
    expect(overview.low).toEqual([{ name: 'Cola', amount: '5 L' }]);
  });
});

describe('Erinnerungen', () => {
  const at = (month: number, day: number, hour: number) =>
    new Date(2027, month - 1, day, hour).toISOString();

  it('erinnert 14 Tage und 1 Tag vor dem MHD, gemeinsam pro Tag', () => {
    const items = [
      item('Käse', { expiryDate: '2027-01-20' }),
      item('Toast', { expiryDate: '2027-01-20' }),
      item('Leer', { expiryDate: '2027-01-20', quantity: 0 }),
    ];
    const reminders = buildReminders(items, [], ANNA, NOW);
    expect(reminders.map((r) => r.at)).toEqual([at(1, 6, 10), at(1, 19, 10)]);
    expect(reminders[0].body).toBe('Käse, Toast (MHD 20.01.2027)');
  });

  it('erinnert nur an eigene, noch offene Leihgeräte', () => {
    const items = [item('Beamer', { isReturnable: true }), item('Cola')];
    const own = withdrawal('Beamer', { eventName: 'Fest' });
    const reminders = buildReminders(
      items,
      [
        own,
        withdrawal('Cola'),
        withdrawal('Beamer', { id: 'fremd', createdBy: 'bert', personName: ANNA.name }),
        withdrawal('Beamer', { id: 'zurueck', items: [{ ...own.items[0], returnedQuantity: 2 }] }),
      ],
      ANNA,
      NOW,
    );
    expect(reminders).toHaveLength(4);
    expect(reminders.every((r) => r.id.startsWith('leihe-tx-Beamer'))).toBe(true);
    expect(reminders[0].body).toBe('Beamer (Fest)');
  });

  it('plant nichts in der Vergangenheit und höchstens 50 Mitteilungen', () => {
    const past = item('Alt', { expiryDate: '2026-12-01' });
    expect(buildReminders([past], [], ANNA, NOW)).toEqual([]);
    const many = Array.from({ length: 60 }, (_, i) =>
      item(`A${i}`, {
        expiryDate: `2027-${String(2 + (i % 10)).padStart(2, '0')}-${String(1 + Math.floor(i / 10)).padStart(2, '0')}`,
      }),
    );
    expect(buildReminders(many, [], ANNA, NOW)).toHaveLength(50);
  });
});
