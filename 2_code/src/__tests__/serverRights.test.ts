import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { MEMBER_ITEM_FIELDS } from '../logic/syncPlan';

// Die Regeln laufen auf dem Server (PocketBase), sind aber reines JavaScript und hier testbar
const require = createRequire(import.meta.url);
const rights = require('../../../server/pb_hooks/keller_rights.js') as {
  CONFIG_ID: string;
  MEMBER_ITEM_FIELDS: string[];
  checkMemberUpdate: (id: string, before: unknown, after: unknown) => string | null;
  memberMayCreateItems: (config: unknown, userId: string, recordId: string) => boolean;
  checkMemberTransactionUpdate: (before: unknown, after: unknown) => string | null;
  parsePayload: (raw: string) => unknown;
  isReservedItem: (name: unknown, category: unknown) => boolean;
};

const tisch = { id: 'tisch', name: 'Biertisch', quantity: 4, unit: 'Stück', minStock: 1 };

describe('Rechte auf dem Server', () => {
  it('App und Server erlauben Mitgliedern dieselben Felder', () => {
    expect([...MEMBER_ITEM_FIELDS].sort()).toEqual([...rights.MEMBER_ITEM_FIELDS].sort());
  });

  it('Mitglieder dürfen buchen, MHD und Stellplatz setzen', () => {
    const after = {
      ...tisch,
      quantity: 2,
      location: 'A1',
      expiryDate: '2027-01-01',
      updatedAt: 'x',
    };
    expect(rights.checkMemberUpdate('abc', tisch, after)).toBeNull();
  });

  it('Mitglieder dürfen Name, Einheit oder Mindestbestand nicht ändern', () => {
    expect(rights.checkMemberUpdate('abc', tisch, { ...tisch, name: 'Tisch' })).toMatch(/Admins/);
    expect(rights.checkMemberUpdate('abc', tisch, { ...tisch, minStock: 0 })).toMatch(/Admins/);
  });

  it('Namen und Kategorie der Einstellungen sind reserviert', () => {
    expect(rights.isReservedItem('__keller_config__', '')).toBe(true);
    expect(rights.isReservedItem('Bier', '__system__')).toBe(true);
    expect(rights.isReservedItem('Bier', 'drinks_food')).toBe(false);
  });

  it('Reihenfolge der Felder und fehlende Werte machen keinen Unterschied', () => {
    const reordered = { minStock: 1, unit: 'Stück', quantity: 4, name: 'Biertisch', id: 'tisch' };
    expect(
      rights.checkMemberUpdate('abc', tisch, { ...reordered, location: undefined }),
    ).toBeNull();
  });

  it('In den Einstellungen dürfen Mitglieder nur Kellerlisten ändern', () => {
    const config = { clubName: 'Keller', memberPermissions: { canBook: true }, projectLists: [] };
    expect(
      rights.checkMemberUpdate(rights.CONFIG_ID, config, {
        ...config,
        projectLists: [{ id: 'p1' }],
        updatedAt: 'x',
      }),
    ).toBeNull();
    expect(
      rights.checkMemberUpdate(rights.CONFIG_ID, config, {
        ...config,
        memberPermissions: { canBook: false },
      }),
    ).toMatch(/Einstellungen/);
  });

  it('liest kaputtes JSON als leer', () => {
    expect(rights.parsePayload('{kaputt')).toBeNull();
    expect(rights.parsePayload('')).toBeNull();
  });

  it('Mitglieder dürfen an Buchungen nur das Zurückgeben vermerken', () => {
    const line = { itemId: 'tisch', itemName: 'Tisch', quantityChange: -2, enteredAmount: 2 };
    const tx = { id: 't1', type: 'withdraw', status: 'open_loan', synced: true, items: [line] };
    const returned = {
      ...tx,
      status: 'completed',
      returnCredits: [],
      items: [{ ...line, returnedQuantity: 2, settled: true }],
    };
    expect(rights.checkMemberTransactionUpdate(tx, returned)).toBeNull();
    expect(
      rights.checkMemberTransactionUpdate(tx, { ...tx, items: [{ ...line, quantityChange: -1 }] }),
    ).toMatch(/Admins/);
    expect(rights.checkMemberTransactionUpdate(tx, { ...tx, personName: 'Jemand' })).toMatch(
      /Admins/,
    );
    expect(rights.checkMemberTransactionUpdate(tx, { ...tx, items: [] })).toMatch(/Admins/);
    expect(rights.checkMemberTransactionUpdate(null, tx)).toMatch(/Admins/);
  });

  it('Inventur: Leihgeräte bekommen den gezählten Bestand als Mindestbestand', () => {
    const leih = { ...tisch, isReturnable: true };
    expect(rights.checkMemberUpdate('abc', leih, { ...leih, quantity: 6, minStock: 6 })).toBeNull();
    expect(rights.checkMemberUpdate('abc', leih, { ...leih, minStock: 9 })).toMatch(/Admins/);
  });

  it('Neue Artikel: nur mit dem Recht, Ausnahmen pro Konto zählen', () => {
    const config = {
      memberPermissions: { canCreateItems: true },
      memberOverrides: { u2: { canCreateItems: false } },
    };
    expect(rights.memberMayCreateItems(config, 'u1', 'neu')).toBe(true);
    expect(rights.memberMayCreateItems(config, 'u2', 'neu')).toBe(false);
    expect(rights.memberMayCreateItems({ memberPermissions: {} }, 'u1', 'neu')).toBe(false);
    expect(rights.memberMayCreateItems(config, 'u1', rights.CONFIG_ID)).toBe(false);
    expect(rights.memberMayCreateItems(null, 'u1', 'neu')).toBe(false);
  });
});
