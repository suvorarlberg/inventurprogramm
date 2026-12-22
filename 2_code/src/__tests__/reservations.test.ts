import { describe, expect, it } from 'vitest';
import {
  consumeReservations,
  findReservationConflicts,
  findShortages,
  shortageReasons,
  updateReservation,
} from '../logic/reservations';
import { applyBooking } from '../logic/inventory';
import type { InventoryItem, KellerlisteProject } from '../types';

const toaster: InventoryItem = {
  id: 'toaster',
  name: 'Sandwichtoaster',
  category: 'equipment',
  unit: 'Stück',
  allowFractions: false,
  isReturnable: true,
  quantity: 1,
  minStock: 0,
  aliases: [],
  updatedAt: '',
};
const cola: InventoryItem = {
  ...toaster,
  id: 'cola',
  name: 'Cola',
  isReturnable: false,
  unit: 'Kiste',
  subUnit: 'Flasche',
  subUnitsPerUnit: 6,
  quantity: 10,
};
const all = [toaster, cola];

function list(name: string, createdAt: string): KellerlisteProject {
  return {
    id: name,
    name,
    createdBy: 'Anna',
    createdAt,
    updatedAt: createdAt,
    status: 'planned',
    items: [],
  };
}

/** Setzt eine Menge auf einer Liste, wie es die Oberfläche macht */
function put(
  lists: KellerlisteProject[],
  listId: string,
  item: InventoryItem,
  amount: number,
  at: string,
  unit = item.unit,
): KellerlisteProject[] {
  return lists.map((p) => {
    if (p.id !== listId) return p;
    const line = { itemId: item.id, itemName: item.name, amount, unit };
    const reservations = updateReservation(lists, p, item, line, at);
    return {
      ...p,
      items: [...p.items.filter((l) => l.itemId !== item.id), { ...line, reservations }],
    };
  });
}

const empty = [list('Sommerfest', '01'), list('Klausur', '02')];
const shortagesOf = (lists: KellerlisteProject[], id: string, items = all, txs = [] as never[]) =>
  findShortages(lists.find((p) => p.id === id)!, items, lists, txs);

describe('Reservierungen durch Kellerlisten', () => {
  it('sperrt den Artikel nur für die spätere Liste und nennt den Grund', () => {
    let lists = put(empty, 'Sommerfest', toaster, 1, '03');
    lists = put(lists, 'Klausur', toaster, 1, '04');
    expect(shortagesOf(lists, 'Sommerfest')).toEqual([]);
    const [shortage] = shortagesOf(lists, 'Klausur');
    expect(shortageReasons(shortage)).toEqual(['1 Stück reserviert für „Sommerfest“ (Anna)']);
  });

  it('es zählt, wann der Artikel eingetragen wurde, nicht wann die Liste angelegt wurde', () => {
    let lists = put(empty, 'Klausur', toaster, 1, '03');
    lists = put(lists, 'Sommerfest', toaster, 1, '04');
    expect(shortagesOf(lists, 'Klausur')).toEqual([]);
    expect(shortagesOf(lists, 'Sommerfest')).toHaveLength(1);
  });

  it('nennt nach dem Ausbuchen die Entnahme als Grund', () => {
    let lists = put(empty, 'Sommerfest', toaster, 1, '03');
    lists = put(lists, 'Klausur', toaster, 1, '04');
    const state = applyBooking(
      { items: all, transactions: [] },
      {
        mode: 'withdraw',
        entries: [{ itemId: 'toaster', amount: 1, unit: 'Stück' }],
        personName: 'Anna',
        eventName: 'Sommerfest',
      },
      '05',
      'tx-1',
    );
    lists = lists.map((p) => (p.id === 'Sommerfest' ? { ...p, status: 'booked' } : p));
    const [shortage] = shortagesOf(lists, 'Klausur', state.items, state.transactions as never[]);
    expect(shortageReasons(shortage)).toEqual(['1 Stück schon ausgebucht für „Sommerfest“ (Anna)']);
  });

  it('gibt frei, wenn die andere Liste gelöscht wird', () => {
    let lists = put(empty, 'Sommerfest', toaster, 1, '03');
    lists = put(lists, 'Klausur', toaster, 1, '04').filter((p) => p.id !== 'Sommerfest');
    expect(shortagesOf(lists, 'Klausur')).toEqual([]);
  });

  it('reserviert nur die Menge: Ist genug da, gehen beide Listen', () => {
    let lists = put(empty, 'Sommerfest', cola, 6, '03');
    lists = put(lists, 'Klausur', cola, 24, '04', 'Flasche');
    expect(shortagesOf(lists, 'Klausur')).toEqual([]);
    lists = put(lists, 'Klausur', cola, 5, '05');
    expect(shortagesOf(lists, 'Klausur')[0]).toMatchObject({ needed: 5, available: 4 });
  });

  it('wer nachträglich erhöht, nimmt der anderen Liste nichts weg', () => {
    let lists = put(empty, 'Sommerfest', cola, 5, '03');
    lists = put(lists, 'Klausur', cola, 5, '04');
    lists = put(lists, 'Sommerfest', cola, 8, '05');
    expect(shortagesOf(lists, 'Klausur')).toEqual([]);
    expect(shortagesOf(lists, 'Sommerfest')[0]).toMatchObject({ needed: 8, available: 5 });
    // Wieder verringert: Der ursprüngliche Platz in der Reihe bleibt
    lists = put(lists, 'Sommerfest', cola, 5, '06');
    expect(shortagesOf(lists, 'Sommerfest')).toEqual([]);
  });

  it('Listen aus älteren Versionen reservieren ab dem Anlegen', () => {
    const line = { itemId: 'toaster', itemName: 'Sandwichtoaster', amount: 1, unit: 'Stück' };
    const lists = empty.map((p) => ({ ...p, items: [line] }));
    expect(shortagesOf(lists, 'Sommerfest')).toEqual([]);
    expect(shortagesOf(lists, 'Klausur')).toHaveLength(1);
  });

  it('nennt den Bestand, wenn sonst nichts der Grund ist', () => {
    const lists = put(empty, 'Klausur', toaster, 2, '03');
    expect(shortageReasons(shortagesOf(lists, 'Klausur')[0])).toEqual(['Nur 1 Stück im Keller']);
  });
});

describe('Reserviertes im Reiter „Buchen“ einzeln entnehmen', () => {
  const take = (itemId: string, amount: number, unit: string) => [{ itemId, amount, unit }];

  it('geht nur mit dem Event der Kellerliste', () => {
    const lists = put(empty, 'Sommerfest', toaster, 1, '03');
    const entries = take('toaster', 1, 'Stück');
    expect(findReservationConflicts(entries, ' sommerfest ', all, lists)).toEqual([]);
    for (const event of [undefined, '', 'Klausur']) {
      const [conflict] = findReservationConflicts(entries, event, all, lists);
      expect(shortageReasons(conflict)).toEqual(['1 Stück reserviert für „Sommerfest“ (Anna)']);
    }
  });

  it('was nicht reserviert ist, bleibt für alle frei', () => {
    const lists = put(empty, 'Sommerfest', cola, 6, '03');
    expect(findReservationConflicts(take('cola', 4, 'Kiste'), '', all, lists)).toEqual([]);
    expect(findReservationConflicts(take('cola', 25, 'Flasche'), '', all, lists)).toHaveLength(1);
  });

  it('eine Liste, die selbst noch wartet, darf die frühere nicht übergehen', () => {
    let lists = put(empty, 'Sommerfest', toaster, 1, '03');
    lists = put(lists, 'Klausur', toaster, 1, '04');
    const entries = take('toaster', 1, 'Stück');
    expect(findReservationConflicts(entries, 'Klausur', all, lists)).toHaveLength(1);
    expect(findReservationConflicts(entries, 'Sommerfest', all, lists)).toEqual([]);
  });

  it('zieht das Entnommene von der Liste ab, der Rest bleibt reserviert', () => {
    let lists = put(empty, 'Sommerfest', cola, 5, '03');
    lists = put(lists, 'Sommerfest', toaster, 1, '03');
    lists = put(lists, 'Klausur', cola, 5, '04');
    lists = put(lists, 'Sommerfest', cola, 8, '05');
    lists = consumeReservations(lists, take('cola', 12, 'Flasche'), 'Sommerfest', all, '06');
    const stock = [toaster, { ...cola, quantity: 8 }];
    const line = lists[0].items.find((l) => l.itemId === 'cola');
    expect(line).toMatchObject({ amount: 6, unit: 'Kiste' });
    // Die andere Liste behält ihre 5 Kisten
    expect(shortagesOf(lists, 'Klausur', stock)).toEqual([]);
    expect(shortagesOf(lists, 'Sommerfest', stock)[0]).toMatchObject({ needed: 6, available: 3 });
  });

  it('ist alles einzeln entnommen, gilt die Liste als ausgebucht', () => {
    const lists = put(empty, 'Sommerfest', toaster, 1, '03');
    const entries = take('toaster', 1, 'Stück');
    const next = consumeReservations(lists, entries, 'Sommerfest', all, '05');
    expect(next[0]).toMatchObject({ status: 'booked', items: [] });
    expect(consumeReservations(lists, entries, 'Klausur', all, '05')).toBe(lists);
  });
});
