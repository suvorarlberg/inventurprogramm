import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InventoryItem, InventoryTransaction } from '../types';
import { applyPushResult, mergeAfterPull } from '../logic/inventory';

/**
 * Ein kleiner PocketBase-Ersatz im Speicher. Damit lässt sich prüfen, was beim Hochladen und Abholen
 * wirklich beim Server ankommt, ohne einen echten Server.
 */
type Row = Record<string, unknown> & { id: string; updated: string };
const server = {
  rows: {
    keller_items: new Map<string, Row>(),
    keller_transactions: new Map<string, Row>(),
  } as Record<string, Map<string, Row>>,
  /** IDs von Buchungen, die der Server mit 403 ablehnt */
  forbidden: new Set<string>(),
  clock: 0,
  lastFilter: '' as string | undefined,
};

function stamp() {
  server.clock += 1;
  return `2026-12-15 10:00:${String(server.clock).padStart(2, '0')}.000Z`;
}

class FakeError extends Error {
  constructor(
    public status: number,
    public response: { message?: string } = {},
  ) {
    super(`status ${status}`);
  }
}

vi.mock('pocketbase', () => {
  class PocketBase {
    authStore = { record: { id: 'user1', role: 'mitglied' }, isValid: true };
    autoCancellation() {}
    filter(raw: string, params: Record<string, string>) {
      return raw.replace('{:since}', `"${params.since}"`);
    }
    collection(name: string) {
      const rows = server.rows[name];
      return {
        async getFullList(opts: { filter?: string; fields?: string } = {}) {
          if (!opts.fields) server.lastFilter = opts.filter;
          let list = [...rows.values()];
          const m = opts.filter?.match(/updated >= "(.*)"/);
          if (m) list = list.filter((r) => r.updated >= m[1]);
          return list.map((r) => (opts.fields === 'id' ? { id: r.id } : { ...r }));
        },
        async getOne(id: string) {
          const row = rows.get(id);
          if (!row) throw new FakeError(404);
          return { ...row };
        },
        async create(data: Row) {
          const payload = data.payload as { id?: string } | undefined;
          if (name === 'keller_transactions' && payload?.id && server.forbidden.has(payload.id)) {
            throw new FakeError(403, { message: 'Nicht erlaubt.' });
          }
          if (rows.has(data.id)) throw new FakeError(400);
          rows.set(data.id, { ...data, updated: stamp() });
        },
        async update(id: string, data: Record<string, unknown>) {
          const row = rows.get(id);
          if (!row) throw new FakeError(404);
          rows.set(id, { ...row, ...data, id, updated: stamp() });
        },
      };
    }
  }
  return { BaseAuthStore: class {}, default: PocketBase };
});

const { pushToPocketBase, pullFromPocketBase, toPocketBaseId, combineIncrementalTxs } =
  await import('../utils/pocketbaseSync');
const { DEFAULT_SETTINGS } = await import('../data/defaultData');

const settings = { ...DEFAULT_SETTINGS, pocketbaseUrl: 'https://pb.example.test' };

function item(id: string, quantity: number): InventoryItem {
  return {
    id,
    name: id,
    category: 'consumables',
    unit: 'Stück',
    allowFractions: false,
    isReturnable: false,
    quantity,
    minStock: 0,
    aliases: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function withdraw(id: string, itemId: string, amount: number): InventoryTransaction {
  return {
    id,
    timestamp: `2026-12-15T10:00:0${id.length % 10}.000Z`,
    type: 'withdraw',
    status: 'completed',
    items: [
      {
        itemId,
        itemName: itemId,
        quantityChange: -amount,
        enteredAmount: amount,
        enteredUnit: 'Stück',
        previousStock: 0,
        newStock: 0,
      },
    ],
    synced: false,
  };
}

function putServerItem(it: InventoryItem) {
  server.rows.keller_items.set(toPocketBaseId(it.id), {
    id: toPocketBaseId(it.id),
    name: it.name,
    category: it.category,
    quantity: it.quantity,
    updated_at: it.updatedAt,
    payload: it,
    updated: stamp(),
  });
}

beforeEach(() => {
  server.rows.keller_items.clear();
  server.rows.keller_transactions.clear();
  server.forbidden.clear();
  server.clock = 0;
  vi.stubGlobal('navigator', { onLine: true });
});

describe('Hochladen', () => {
  it('lädt die übrigen Buchungen hoch, wenn der Server eine ablehnt', async () => {
    putServerItem(item('bier', 10));
    putServerItem(item('cola', 10));
    const ok = withdraw('tx-ok', 'bier', 2);
    const bad = withdraw('tx-bad', 'cola', 3);
    server.forbidden.add('tx-bad');

    const result = await pushToPocketBase(settings, [item('bier', 8), item('cola', 7)], [ok, bad]);

    expect(result?.pushed).toEqual([ok]);
    expect(result?.rejected.get('tx-bad')).toBe('Nicht erlaubt.');
    // Der Bestand ändert sich nur für die Buchung, die angekommen ist
    expect(server.rows.keller_items.get(toPocketBaseId('bier'))?.quantity).toBe(8);
    expect(server.rows.keller_items.get(toPocketBaseId('cola'))?.quantity).toBe(10);
    expect(server.rows.keller_transactions.has(toPocketBaseId('tx-ok'))).toBe(true);
  });

  it('merkt sich den Grund der Ablehnung und löscht ihn, sobald die Buchung ankommt', () => {
    const bad = withdraw('tx-bad', 'cola', 1);
    const rejected = applyPushResult([bad], [], new Map([['tx-bad', 'Nicht erlaubt.']]));
    expect(rejected[0]).toMatchObject({ synced: false, syncError: 'Nicht erlaubt.' });
    const accepted = applyPushResult(rejected, [rejected[0]], new Map());
    expect(accepted[0].synced).toBe(true);
    expect(accepted[0].syncError).toBeUndefined();
  });

  it('lädt den Grund der Ablehnung nicht mit hoch', async () => {
    putServerItem(item('bier', 10));
    const tx = { ...withdraw('tx-1', 'bier', 1), syncError: 'alt' };
    await pushToPocketBase(settings, [item('bier', 9)], [tx]);
    const payload = server.rows.keller_transactions.get(toPocketBaseId('tx-1'))
      ?.payload as InventoryTransaction;
    expect(payload.syncError).toBeUndefined();
  });

  it('zwei gleichzeitige Uploads legen eine Buchung nur einmal an', async () => {
    putServerItem(item('bier', 10));
    const tx = withdraw('tx-1', 'bier', 1);
    const [a, b] = await Promise.all([
      pushToPocketBase(settings, [item('bier', 9)], [tx]),
      pushToPocketBase(settings, [item('bier', 9)], [tx]),
    ]);
    expect(a?.pushed).toHaveLength(1);
    expect(b?.rejected.size).toBe(0);
    expect(server.rows.keller_transactions.size).toBe(1);
  });
});

describe('Abholen', () => {
  it('holt beim zweiten Mal nur die Änderungen und erkennt gelöschte Buchungen', async () => {
    putServerItem(item('bier', 10));
    await pushToPocketBase(
      settings,
      [item('bier', 9)],
      [withdraw('tx-1', 'bier', 1), withdraw('tx-22', 'bier', 1)],
    );

    const first = await pullFromPocketBase(settings, { cursor: null, knownTxs: [] });
    expect(server.lastFilter).toBeUndefined();
    expect(first?.transactions.map((t) => t.id).sort()).toEqual(['tx-1', 'tx-22']);

    // Auf einem anderen Gerät: eine neue Buchung, eine gelöscht
    server.rows.keller_transactions.delete(toPocketBaseId('tx-1'));
    await pushToPocketBase(settings, [item('bier', 8)], [withdraw('tx-333', 'bier', 1)]);

    const second = await pullFromPocketBase(settings, {
      cursor: first!.cursor,
      knownTxs: first!.transactions,
    });
    expect(server.lastFilter).toContain('updated >=');
    expect(second?.transactions.map((t) => t.id).sort()).toEqual(['tx-22', 'tx-333']);
  });

  it('holt alles, wenn der letzte Stand zu alt ist oder zu einem anderen Konto gehört', async () => {
    putServerItem(item('bier', 10));
    await pushToPocketBase(settings, [item('bier', 9)], [withdraw('tx-1', 'bier', 1)]);
    const first = await pullFromPocketBase(settings, { cursor: null, knownTxs: [] });
    await pullFromPocketBase(settings, {
      cursor: { ...first!.cursor!, userId: 'jemand-anders' },
      knownTxs: first!.transactions,
    });
    expect(server.lastFilter).toBeUndefined();
    await pullFromPocketBase(settings, {
      cursor: { ...first!.cursor!, fullAt: Date.now() - 2 * 60 * 60 * 1000 },
      knownTxs: first!.transactions,
    });
    expect(server.lastFilter).toBeUndefined();
  });

  it('übernimmt nur abgeglichene Buchungen des Geräts als Server-Stand', () => {
    const synced = { ...withdraw('tx-1', 'bier', 1), synced: true };
    const local = withdraw('tx-2', 'bier', 1);
    const ids = new Set([toPocketBaseId('tx-1'), toPocketBaseId('tx-2')]);
    expect(combineIncrementalTxs([synced, local], ids, []).map((t) => t.id)).toEqual(['tx-1']);
  });

  it('behält abgelehnte Buchungen auf dem Gerät, auch wenn sie auf dem Server fehlen', () => {
    const bad = { ...withdraw('tx-bad', 'cola', 1), syncError: 'Nicht erlaubt.' };
    const remote = [{ ...withdraw('tx-ok', 'bier', 1), synced: true }];
    const snapshot = [bad];
    const merged = mergeAfterPull(snapshot, snapshot, remote, (t) => !t.synced);
    expect(merged.map((t) => t.id)).toEqual(['tx-ok', 'tx-bad']);
  });
});
