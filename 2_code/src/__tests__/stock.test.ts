import { describe, expect, it } from 'vitest';
import { computeShoppingLines, drinkGroupLiters, isLow, litersOfItem } from '../logic/stock';
import type { InventoryItem } from '../types';

function item(id: string, extra: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id,
    name: id,
    category: 'drinks_food',
    unit: 'Flasche',
    allowFractions: true,
    isReturnable: false,
    quantity: 0,
    minStock: 0,
    aliases: [],
    updatedAt: '',
    ...extra,
  };
}

const cola15 = item('cola15', {
  quantity: 2,
  unit: 'Kiste',
  subUnit: 'Flasche',
  subUnitsPerUnit: 6,
  litersPerBottle: 1.5,
  drinkGroupId: 'cola',
  drinkGroupName: 'Cola',
  drinkGroupMinLiters: 30,
});
const cola2 = item('cola2', {
  quantity: 3,
  litersPerBottle: 2,
  drinkGroupId: 'cola',
  drinkGroupName: 'Cola',
  drinkGroupMinLiters: 30,
});

describe('Getränke in Litern', () => {
  it('rechnet Kisten und Flaschen in Liter um', () => {
    expect(litersOfItem(cola15)).toBe(18);
    expect(litersOfItem(cola2)).toBe(6);
    expect(drinkGroupLiters([cola15, cola2], 'cola')).toBe(24);
  });

  it('Mindestbestand gilt für das ganze Getränk', () => {
    expect(isLow(cola2, [cola15, cola2])).toBe(true);
    expect(isLow(cola2, [{ ...cola15, quantity: 3 }, cola2])).toBe(false);
  });

  it('Einkaufsliste füllt die fehlenden Liter mit der häufigsten Flaschengröße', () => {
    const lines = computeShoppingLines([cola15, cola2]);
    expect(lines.map((l) => l.item.id)).toEqual(['cola15', 'cola2']);
    expect(lines[0].suggested).toBe(1); // 6 L fehlen, 1 Kiste = 9 L
    expect(lines[1].suggested).toBe(0);
    expect(lines[0].missingLiters).toBe(6);
  });
});

describe('Leihgeräte', () => {
  const tisch = item('tisch', { isReturnable: true, quantity: 4, minStock: 6, unit: 'Stück' });
  it('verliehene Stücke fehlen nicht', () => {
    expect(isLow(tisch, [tisch], { tisch: 2 })).toBe(false);
    expect(isLow(tisch, [tisch], { tisch: 1 })).toBe(true);
  });
});
