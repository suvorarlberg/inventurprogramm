import PocketBase from 'pocketbase';
import {
  AppSettings,
  CategoryInfo,
  InventoryItem,
  InventoryTransaction,
  KellerlisteProject,
  MemberPermissions,
} from '../types';

export const CONFIG_ROW_ID = '__keller_config__';
/** Öffentliche Adresse der Web-App (GitHub Pages) */
export const PUBLIC_APP_URL = 'https://keller.schuelerunion-vorarlberg.at/';

/** Die Android-App wird beim Veröffentlichen mitgebaut und liegt neben der Web-App */
export const APK_DOWNLOAD_URL = `${PUBLIC_APP_URL}Vereinskeller.apk`;

export const POCKETBASE_DEFAULT_URL = 'https://api.keller.schuelerunion-vorarlberg.at';

/** Gemeinsame Einstellungen für alle Geräte. Enthält keine Passwörter: Konten liegen in `users`. */
export interface CloudConfigPayload {
  clubName: string;
  allowedMembers?: string[];
  memberPermissions?: MemberPermissions;
  adminCanDownloadApp?: boolean;
  projectLists?: KellerlisteProject[];
  categories: CategoryInfo[];
  deletedCategoryIds?: string[];
  commonEvents: string[];
  updatedAt: string;
}

export const POCKETBASE_COLLECTIONS_INFO = `PocketBase Collections-Konfiguration (https://api.keller.schuelerunion-vorarlberg.at/_/):
Die Regeln setzt die Migration server/pb_migrations/1796270000_keller_accounts.js.

1. keller_items (Base): name, category, quantity (Number), updated_at, payload (JSON)
   Regeln: nur angemeldete, nicht gesperrte Konten aus users
2. keller_transactions (Base): timestamp, type, payload (JSON)
   Regeln: wie keller_items
3. users (Auth): name, role ("admin" oder "mitglied"), isDisabled, mustChangePassword
   Mitglieder verwalten nur Admins. Admin-Konten ändert nur der Superuser.
`;

export function normalizePocketBaseUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return '';
  return rawUrl
    .trim()
    .replace(/\/api(\/.*)?$/i, '')
    .replace(/\/_(\/.*)?$/i, '')
    .replace(/\/+$/, '');
}

/**
 * PocketBase verlangt für das Systemfeld `id` exakt 15 Zeichen (`^[a-z0-9]{15}$`).
 * Diese Funktion wandelt beliebige App-IDs (z. B. "__keller_config__", "item-1730...", "tx-1730...")
 * deterministisch in eine gültige 15-stellige PocketBase-ID um.
 */
export function toPocketBaseId(rawId: string): string {
  const trimmed = rawId.trim();
  if (trimmed === CONFIG_ROW_ID || trimmed === 'kellerconfig000') {
    return 'kellerconfig000';
  }
  if (trimmed === '__app_config__' || trimmed === 'appconfig000000') {
    return 'appconfig000000';
  }
  if (trimmed === '__sip_users_config__' || trimmed === 'sipusersconfig0') {
    return 'sipusersconfig0';
  }
  if (/^[a-z0-9]{15}$/.test(trimmed)) {
    return trimmed;
  }

  const cleanPrefix = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 5)
    .padEnd(5, '0');

  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i * 31);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(36).padStart(5, '0').slice(-5);
  const part2 = (h2 >>> 0).toString(36).padStart(5, '0').slice(-5);
  return `${cleanPrefix}${part1}${part2}`.slice(0, 15).padEnd(15, '0');
}

function parseJsonPayload<T>(raw: unknown): T | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object') {
    return raw as T;
  }
  return null;
}

let cachedClient: PocketBase | null = null;
let cachedUrl = '';

export function getPocketBaseClient(settings: AppSettings): PocketBase | null {
  const url = normalizePocketBaseUrl(settings.pocketbaseUrl);
  if (!url) return null;

  if (cachedClient && cachedUrl === url) {
    return cachedClient;
  }

  try {
    const pb = new PocketBase(url);
    pb.autoCancellation(false);
    cachedClient = pb;
    cachedUrl = url;
    return pb;
  } catch {
    return null;
  }
}

export async function pullFromPocketBase(settings: AppSettings): Promise<{
  items: InventoryItem[];
  transactions: InventoryTransaction[];
  config: CloudConfigPayload | null;
} | null> {
  const client = getPocketBaseClient(settings);
  if (!client || !navigator.onLine) return null;

  const [itemsRes, txListRes] = await Promise.all([
    client.collection('keller_items').getFullList({ requestKey: null }),
    client.collection('keller_transactions').getList(1, 250, { requestKey: null }),
  ]);

  let config: CloudConfigPayload | null = null;
  const items: InventoryItem[] = [];
  const configPbId = toPocketBaseId(CONFIG_ROW_ID);

  for (const row of itemsRes) {
    const payload = parseJsonPayload<Record<string, unknown>>(row.payload);
    const isConfigRow =
      row.id === CONFIG_ROW_ID ||
      row.id === configPbId ||
      row.name === CONFIG_ROW_ID ||
      (row.category === '__system__' && row.name === '__keller_config__');

    if (isConfigRow && payload) {
      config = payload as unknown as CloudConfigPayload;
    } else if (
      (typeof row.id === 'string' && row.id.startsWith('__')) ||
      (typeof row.name === 'string' && row.name.startsWith('__')) ||
      row.category === '__system__' ||
      row.id === toPocketBaseId('__app_config__') ||
      row.id === toPocketBaseId('__sip_users_config__')
    ) {
      continue;
    } else if (payload && typeof payload === 'object') {
      const p = payload as unknown as InventoryItem;
      const itemId = p.id || row.id;
      if (itemId && !String(itemId).startsWith('__')) {
        items.push({
          ...p,
          id: String(itemId),
          name: p.name || String(row.name || 'Artikel'),
          category: p.category || String(row.category || 'consumables'),
          quantity: typeof p.quantity === 'number' ? p.quantity : Number(row.quantity) || 0,
          unit: p.unit || 'Stück',
        });
      }
    }
  }

  items.sort((a, b) => a.name.localeCompare(b.name, 'de'));

  const transactions: InventoryTransaction[] = (txListRes.items || [])
    .map((r) => {
      const p = parseJsonPayload<InventoryTransaction>(r.payload);
      if (!p || !p.id) return null;
      return {
        ...p,
        timestamp: p.timestamp || String(r.timestamp || r.created || new Date().toISOString()),
        type: p.type || (r.type as InventoryTransaction['type']) || 'withdraw',
        synced: true,
      };
    })
    .filter((t): t is InventoryTransaction => Boolean(t))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  return { items, transactions, config };
}

async function upsertPocketBaseRecord(
  client: PocketBase,
  collectionName: string,
  pbId: string,
  data: Record<string, unknown>,
  existingIds?: Set<string>
): Promise<void> {
  if (existingIds) {
    if (existingIds.has(pbId)) {
      await client.collection(collectionName).update(pbId, data, { requestKey: null });
    } else {
      await client
        .collection(collectionName)
        .create({ id: pbId, ...data }, { requestKey: null });
      existingIds.add(pbId);
    }
    return;
  }

  try {
    await client.collection(collectionName).update(pbId, data, { requestKey: null });
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status;
    if (status === 404) {
      await client
        .collection(collectionName)
        .create({ id: pbId, ...data }, { requestKey: null });
    } else {
      throw err;
    }
  }
}

export async function pushConfigToPocketBase(
  settings: AppSettings,
  deletedCategoryIds: string[] = []
): Promise<boolean> {
  const client = getPocketBaseClient(settings);
  if (!client || !navigator.onLine) return false;

  const now = new Date().toISOString();
  const configPayload: CloudConfigPayload = {
    clubName: settings.clubName,
    allowedMembers: settings.allowedMembers || [],
    memberPermissions: settings.memberPermissions,
    adminCanDownloadApp: settings.adminCanDownloadApp ?? false,
    projectLists: settings.projectLists || [],
    categories: settings.categories,
    deletedCategoryIds,
    commonEvents: settings.commonEvents,
    updatedAt: now,
  };

  const pbId = toPocketBaseId(CONFIG_ROW_ID);
  await upsertPocketBaseRecord(client, 'keller_items', pbId, {
    name: CONFIG_ROW_ID,
    category: '__system__',
    quantity: 0,
    updated_at: now,
    payload: configPayload,
  });

  return true;
}

export async function pushToPocketBase(
  settings: AppSettings,
  items: InventoryItem[],
  transactions: InventoryTransaction[]
): Promise<boolean> {
  const client = getPocketBaseClient(settings);
  if (!client || !navigator.onLine) return false;

  const now = new Date().toISOString();
  const configPayload: CloudConfigPayload = {
    clubName: settings.clubName,
    allowedMembers: settings.allowedMembers || [],
    memberPermissions: settings.memberPermissions,
    adminCanDownloadApp: settings.adminCanDownloadApp ?? false,
    projectLists: settings.projectLists || [],
    categories: settings.categories,
    commonEvents: settings.commonEvents,
    updatedAt: now,
  };

  const [existingItemsRes, existingTxsRes] = await Promise.all([
    client
      .collection('keller_items')
      .getFullList({ fields: 'id,quantity,updated_at', requestKey: null })
      .catch(() => []),
    client
      .collection('keller_transactions')
      .getFullList({ fields: 'id', requestKey: null })
      .catch(() => []),
  ]);

  const existingItemsMap = new Map<string, { quantity?: number; updated_at?: string }>();
  const existingItemIds = new Set<string>();
  for (const r of existingItemsRes) {
    existingItemIds.add(r.id);
    existingItemsMap.set(r.id, {
      quantity: typeof r.quantity === 'number' ? r.quantity : Number(r.quantity),
      updated_at: typeof r.updated_at === 'string' ? r.updated_at : undefined,
    });
  }

  const existingTxIds = new Set<string>(existingTxsRes.map((r) => r.id));

  // 1. Config-Datensatz immer aktualisieren
  const configPbId = toPocketBaseId(CONFIG_ROW_ID);
  await upsertPocketBaseRecord(
    client,
    'keller_items',
    configPbId,
    {
      name: CONFIG_ROW_ID,
      category: '__system__',
      quantity: 0,
      updated_at: now,
      payload: configPayload,
    },
    existingItemIds
  );

  // 2. Neue oder geänderte Inventar-Artikel synchronisieren
  const itemsToSync = items.filter((item) => {
    const pbId = toPocketBaseId(item.id);
    const existing = existingItemsMap.get(pbId);
    if (!existing) return true;
    const sameQty = existing.quantity === item.quantity;
    const sameTime =
      existing.updated_at &&
      item.updatedAt &&
      new Date(existing.updated_at).getTime() === new Date(item.updatedAt).getTime();
    return !(sameQty && sameTime);
  });

  await Promise.all(
    itemsToSync.map((item) => {
      const pbId = toPocketBaseId(item.id);
      return upsertPocketBaseRecord(
        client,
        'keller_items',
        pbId,
        {
          name: item.name,
          category: item.category,
          quantity: item.quantity,
          updated_at: item.updatedAt || now,
          payload: item,
        },
        existingItemIds
      );
    })
  );

  // 3. Ausstehende oder aktualisierte Buchungen synchronisieren
  const unsyncedTxs = transactions.filter((tx) => !tx.synced);
  const txsToPush = unsyncedTxs.length > 0 ? unsyncedTxs : transactions.slice(0, 25);

  await Promise.all(
    txsToPush.map((tx) => {
      const pbId = toPocketBaseId(tx.id);
      return upsertPocketBaseRecord(
        client,
        'keller_transactions',
        pbId,
        {
          timestamp: tx.timestamp,
          type: tx.type,
          payload: { ...tx, synced: true },
        },
        existingTxIds
      );
    })
  );

  return true;
}

export async function deleteItemFromPocketBase(
  settings: AppSettings,
  itemId: string
): Promise<void> {
  const client = getPocketBaseClient(settings);
  if (!client || !navigator.onLine) return;
  try {
    await client
      .collection('keller_items')
      .delete(toPocketBaseId(itemId), { requestKey: null });
  } catch {
    // Ignorieren, falls der Artikel noch nicht in PocketBase existierte
  }
}

export async function deleteTransactionFromPocketBase(
  settings: AppSettings,
  txId: string
): Promise<void> {
  const client = getPocketBaseClient(settings);
  if (!client || !navigator.onLine) return;
  try {
    await client
      .collection('keller_transactions')
      .delete(toPocketBaseId(txId), { requestKey: null });
  } catch {
    // Ignorieren, falls die Buchung noch nicht in PocketBase existierte
  }
}

/**
 * Erzeugt einen Einladungs-Link (inkl. PocketBase-Server-URL), der als QR-Code an die Kellertür
 * gehängt werden kann, damit Vereinsmitglieder mit 1 Scan sofort mit derselben Datenbank verbunden sind.
 */
export function buildShareableAppUrl(settings: AppSettings): string {
  const isNativeOrLocal =
    window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'file:' ||
    window.location.hostname === 'localhost';
  const baseUrl = isNativeOrLocal
    ? PUBLIC_APP_URL
    : window.location.origin + window.location.pathname;
  const params = new URLSearchParams();
  if (settings.clubName) params.set('club', settings.clubName);
  const cleanUrl = normalizePocketBaseUrl(settings.pocketbaseUrl);
  if (cleanUrl) params.set('dbUrl', cleanUrl);

  const query = params.toString();
  return query ? `${baseUrl}?${query}` : baseUrl;
}
