import PocketBase from 'pocketbase';
import { resolveMemberPermissions } from '../data/defaultData';
import {
  AppSettings,
  CategoryInfo,
  InventoryItem,
  InventoryTransaction,
  KellerlisteProject,
  MemberPermissions,
} from '../types';
import { KellerAuthStore } from './authStore';
import type { ItemEdits } from '../logic/itemEdits';
import { clearItemEdits, getItemEdits } from '../state/itemEdits';
import { MEMBER_ITEM_FIELDS, planItemPush, ServerItemRow } from '../logic/syncPlan';

export const CONFIG_ROW_ID = '__keller_config__';
/** Öffentliche Adresse der Web-App (GitHub Pages) */
export const PUBLIC_APP_URL = 'https://keller.schuelerunion-vorarlberg.at/';

/** Name der heruntergeladenen Datei, mit der Version. Die Adresse selbst bleibt immer gleich. */
export const APK_FILE_NAME =
  typeof __APP_VERSION__ === 'string'
    ? `Inventurprogramm-${__APP_VERSION__}.apk`
    : 'Inventurprogramm.apk';

/** Die Android-App wird beim Veröffentlichen mitgebaut und liegt neben der Web-App */
export const APK_DOWNLOAD_URL = `${PUBLIC_APP_URL}Inventurprogramm.apk`;

export const POCKETBASE_DEFAULT_URL = 'https://api.keller.schuelerunion-vorarlberg.at';

/** Gemeinsame Einstellungen für alle Geräte. Enthält keine Passwörter: Konten liegen in `users`. */
export interface CloudConfigPayload {
  clubName: string;
  allowedMembers?: string[];
  memberPermissions?: MemberPermissions;
  adminCanDownloadApp?: boolean;
  memberOverrides?: Record<string, Partial<MemberPermissions>>;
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
    const pb = new PocketBase(url, new KellerAuthStore());
    pb.autoCancellation(false);
    cachedClient = pb;
    cachedUrl = url;
    return pb;
  } catch {
    return null;
  }
}

/**
 * Stand des letzten Abholens der Buchungen. Damit holt die App beim nächsten Mal nur, was sich seither
 * geändert hat, statt alle 15 Sekunden das ganze Logbuch.
 */
export interface TxPullCursor {
  /** Server-Adresse, für die der Stand gilt */
  url: string;
  /** Konto, für das der Stand gilt */
  userId: string;
  /** Größter Zeitstempel `updated` der zuletzt geholten Buchungen (Uhr des Servers) */
  updated: string;
  /** Wann zuletzt alles geholt wurde (Uhr des Geräts) */
  fullAt: number;
}

/** So oft holt die App trotzdem einmal alles, falls etwas danebengegangen ist */
export const FULL_PULL_INTERVAL_MS = 60 * 60 * 1000;

/** Ob das Abholen nur die Änderungen braucht oder alles */
export function canPullIncrementally(
  cursor: TxPullCursor | null,
  url: string,
  userId: string | undefined,
  nowMs: number,
): cursor is TxPullCursor {
  return Boolean(
    cursor &&
    userId &&
    cursor.url === url &&
    cursor.userId === userId &&
    cursor.updated &&
    nowMs - cursor.fullAt < FULL_PULL_INTERVAL_MS,
  );
}

/**
 * Setzt die Buchungen vom Server zusammen: was das Gerät schon vom Server kennt, ohne die dort
 * gelöschten, plus alles, was sich seit dem letzten Mal geändert hat.
 */
export function combineIncrementalTxs(
  known: InventoryTransaction[],
  serverIds: Set<string>,
  changed: InventoryTransaction[],
  toServerId: (id: string) => string = toPocketBaseId,
): InventoryTransaction[] {
  const byId = new Map<string, InventoryTransaction>();
  for (const tx of known) {
    if (tx.synced && serverIds.has(toServerId(tx.id))) byId.set(tx.id, tx);
  }
  for (const tx of changed) byId.set(tx.id, tx);
  return [...byId.values()].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );
}

export interface PullResult {
  items: InventoryItem[];
  transactions: InventoryTransaction[];
  config: CloudConfigPayload | null;
  /** Neuer Stand für das nächste Abholen, null wenn nichts bekannt ist */
  cursor: TxPullCursor | null;
}

export async function pullFromPocketBase(
  settings: AppSettings,
  /** Was das Gerät schon vom Server kennt, und der Stand des letzten Abholens */
  previous?: { cursor: TxPullCursor | null; knownTxs: InventoryTransaction[] },
): Promise<PullResult | null> {
  const client = getPocketBaseClient(settings);
  if (!client || !navigator.onLine) return null;

  const url = normalizePocketBaseUrl(settings.pocketbaseUrl);
  const userId = client.authStore.record?.id;
  const nowMs = Date.now();
  const incremental =
    previous && canPullIncrementally(previous.cursor, url, userId, nowMs) ? previous.cursor : null;

  const [itemsRes, txListRes, txIdsRes] = await Promise.all([
    client.collection('keller_items').getFullList({ requestKey: null }),
    // Neueste zuerst. Beim schnellen Abholen nur, was sich seit dem letzten Mal geändert hat.
    client.collection('keller_transactions').getFullList({
      sort: '-created',
      batch: 500,
      requestKey: null,
      ...(incremental
        ? { filter: client.filter('updated >= {:since}', { since: incremental.updated }) }
        : {}),
    }),
    // Nur die IDs, um auf anderen Geräten gelöschte Buchungen zu erkennen
    incremental
      ? client
          .collection('keller_transactions')
          .getFullList({ fields: 'id', batch: 1000, requestKey: null })
      : Promise.resolve(null),
  ]);

  let newestUpdated = incremental?.updated ?? '';
  for (const r of txListRes) {
    if (typeof r.updated === 'string' && r.updated > newestUpdated) newestUpdated = r.updated;
  }
  const cursor: TxPullCursor | null =
    userId && newestUpdated
      ? { url, userId, updated: newestUpdated, fullAt: incremental ? incremental.fullAt : nowMs }
      : null;

  let config: CloudConfigPayload | null = null;
  const items: InventoryItem[] = [];
  const configPbId = toPocketBaseId(CONFIG_ROW_ID);

  for (const row of itemsRes) {
    const payload = parseJsonPayload<Record<string, unknown>>(row.payload);
    // Nur die feste ID zählt. Name und Kategorie könnte auch ein anderer Datensatz tragen.
    const isConfigRow = row.id === configPbId;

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

  const fetchedTxs: InventoryTransaction[] = (txListRes || [])
    .map((r): InventoryTransaction | null => {
      const p = parseJsonPayload<InventoryTransaction>(r.payload);
      if (!p || !p.id) return null;
      return {
        ...p,
        timestamp: p.timestamp || String(r.timestamp || r.created || new Date().toISOString()),
        type: p.type || (r.type as InventoryTransaction['type']) || 'withdraw',
        createdBy: typeof r.created_by === 'string' && r.created_by ? r.created_by : undefined,
        synced: true,
      };
    })
    .filter((t): t is InventoryTransaction => Boolean(t))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const transactions =
    incremental && txIdsRes && previous
      ? combineIncrementalTxs(previous.knownTxs, new Set(txIdsRes.map((r) => r.id)), fetchedTxs)
      : fetchedTxs;

  return { items, transactions, config, cursor };
}

async function upsertPocketBaseRecord(
  client: PocketBase,
  collectionName: string,
  pbId: string,
  data: Record<string, unknown>,
  existingIds?: Set<string>,
): Promise<void> {
  if (existingIds) {
    if (existingIds.has(pbId)) {
      await client.collection(collectionName).update(pbId, data, { requestKey: null });
    } else {
      try {
        await client.collection(collectionName).create({ id: pbId, ...data }, { requestKey: null });
      } catch (err) {
        // Inzwischen von einem anderen Gerät angelegt: dann ändern statt anlegen
        if ((err as { status?: number })?.status !== 400) throw err;
        await client.collection(collectionName).update(pbId, data, { requestKey: null });
      }
      existingIds.add(pbId);
    }
    return;
  }

  try {
    await client.collection(collectionName).update(pbId, data, { requestKey: null });
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status;
    if (status === 404) {
      await client.collection(collectionName).create({ id: pbId, ...data }, { requestKey: null });
    } else {
      throw err;
    }
  }
}

/**
 * Schreibt die gemeinsamen Einstellungen. Mit `onlyFields` werden nur diese Felder ersetzt und der
 * Rest bleibt, wie er auf dem Server steht. So überschreibt z. B. ein Mitglied beim Speichern einer
 * Kellerliste nicht die Rechte, die ein Admin inzwischen geändert hat.
 */
export async function pushConfigToPocketBase(
  settings: AppSettings,
  deletedCategoryIds: string[] = [],
  onlyFields?: (keyof CloudConfigPayload)[],
): Promise<boolean> {
  const client = getPocketBaseClient(settings);
  if (!client || !navigator.onLine) return false;

  const now = new Date().toISOString();
  const pbId = toPocketBaseId(CONFIG_ROW_ID);
  const fullPayload: CloudConfigPayload = {
    clubName: settings.clubName,
    allowedMembers: settings.allowedMembers || [],
    memberPermissions: settings.memberPermissions,
    adminCanDownloadApp: settings.adminCanDownloadApp ?? false,
    memberOverrides: settings.memberOverrides ?? {},
    projectLists: settings.projectLists || [],
    categories: settings.categories,
    // Frühere Löschungen mitnehmen. Eine neu angelegte Kategorie gilt nicht mehr als gelöscht.
    deletedCategoryIds: [
      ...new Set([...(settings.deletedCategoryIds || []), ...deletedCategoryIds]),
    ].filter((id) => !settings.categories.some((c) => c.id === id)),
    commonEvents: settings.commonEvents,
    updatedAt: now,
  };

  let configPayload = fullPayload;
  if (onlyFields) {
    let current: CloudConfigPayload | null = null;
    try {
      const row = await client.collection('keller_items').getOne(pbId, { requestKey: null });
      current = parseJsonPayload<CloudConfigPayload>(row.payload);
    } catch (err) {
      // Gibt es noch keine Einstellungen auf dem Server, werden sie vollständig angelegt
      if ((err as { status?: number })?.status !== 404) throw err;
    }
    if (current) {
      configPayload = { ...current, updatedAt: now };
      for (const field of onlyFields) {
        (configPayload as unknown as Record<string, unknown>)[field] = fullPayload[field];
      }
    }
  }

  await upsertPocketBaseRecord(client, 'keller_items', pbId, {
    name: CONFIG_ROW_ID,
    category: '__system__',
    quantity: 0,
    updated_at: now,
    payload: configPayload,
  });

  return true;
}

/** Ergebnis eines Hochladens: was angekommen ist und was der Server abgelehnt hat (mit Grund) */
export interface PushResult {
  pushed: InventoryTransaction[];
  rejected: Map<string, string>;
  /** Namen der Artikel, deren Änderung der Server abgelehnt hat */
  rejectedEdits: string[];
}

/** Ein Fehler ohne Antwort (kein Empfang) oder ein vorübergehender Server-Fehler */
function isTemporaryError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  return typeof status !== 'number' || status === 0 || status === 429 || status >= 500;
}

/** Lesbarer Grund, warum der Server eine Buchung abgelehnt hat */
export function rejectionReason(err: unknown): string {
  const status = (err as { status?: number })?.status;
  const message = (err as { response?: { message?: unknown } })?.response?.message;
  const text = typeof message === 'string' && message.trim() ? message.trim() : '';
  if (status === 401) return 'Nicht angemeldet. Bitte neu anmelden.';
  if (status === 403) return text || 'Dafür fehlt dir das Recht.';
  return text || `Vom Server abgelehnt (Fehler ${status}).`;
}

/**
 * Hochladen läuft immer nur einmal gleichzeitig. Sonst legen der Abgleich und eine gerade gebuchte
 * Entnahme dieselbe Buchung zweimal an.
 */
let pushQueue: Promise<unknown> = Promise.resolve();

export function pushToPocketBase(
  settings: AppSettings,
  items: InventoryItem[],
  transactions: InventoryTransaction[],
): Promise<PushResult | null> {
  const run = pushQueue.then(
    () => pushNow(settings, items, transactions),
    () => pushNow(settings, items, transactions),
  );
  pushQueue = run.catch(() => undefined);
  return run;
}

async function pushNow(
  settings: AppSettings,
  items: InventoryItem[],
  transactions: InventoryTransaction[],
): Promise<PushResult | null> {
  const client = getPocketBaseClient(settings);
  if (!client || !navigator.onLine) return null;

  const now = new Date().toISOString();
  const edits = getItemEdits();

  // Ohne aktuellen Stand vom Server wird nichts hochgeladen, sonst könnten Buchungen doppelt zählen
  const [existingItemsRes, existingTxsRes] = await Promise.all([
    client
      .collection('keller_items')
      .getFullList({ fields: 'id,quantity,updated_at,payload', requestKey: null }),
    client.collection('keller_transactions').getFullList({ fields: 'id', requestKey: null }),
  ]);

  const serverRows = new Map<string, ServerItemRow>();
  const existingItemIds = new Set<string>();
  for (const r of existingItemsRes) {
    existingItemIds.add(r.id);
    serverRows.set(r.id, {
      quantity: typeof r.quantity === 'number' ? r.quantity : Number(r.quantity) || 0,
      updatedAt: typeof r.updated_at === 'string' ? r.updated_at : undefined,
      payload: parseJsonPayload<InventoryItem>(r.payload),
    });
  }
  const existingTxIds = new Set<string>(existingTxsRes.map((r) => r.id));
  const knownBeforePush = new Set(existingTxIds);

  // 1. Zuerst die Buchungen, jede für sich. Lehnt der Server eine ab (z. B. fehlendes Recht), gehen
  //    die übrigen trotzdem hoch. Nur, was noch nicht auf dem Server ist.
  const txsToPush = transactions.filter((tx) => !tx.synced);
  const pushed: InventoryTransaction[] = [];
  const rejected = new Map<string, string>();
  let temporaryError: unknown = null;

  const outcomes = await Promise.allSettled(
    txsToPush.map((tx) =>
      upsertPocketBaseRecord(
        client,
        'keller_transactions',
        toPocketBaseId(tx.id),
        { timestamp: tx.timestamp, type: tx.type, payload: txPayload(tx) },
        existingTxIds,
      ),
    ),
  );
  outcomes.forEach((outcome, i) => {
    const tx = txsToPush[i];
    if (outcome.status === 'fulfilled') pushed.push(tx);
    else if (isTemporaryError(outcome.reason)) temporaryError = outcome.reason;
    else rejected.set(tx.id, rejectionReason(outcome.reason));
  });

  // 2. Dann die Artikel. Bestandsänderungen zählen nur aus Buchungen, die jetzt auf dem Server sind.
  //    Welche Artikel mit welchem Bestand hochgehen, rechnet planItemPush aus (Server-Stand von vorher
  //    plus die neuen Buchungen). Mitglieder ändern nur, was der Server ihnen erlaubt.
  const pushedIds = new Set(pushed.map((tx) => tx.id));
  const failedIds = new Set(txsToPush.filter((tx) => !pushedIds.has(tx.id)).map((tx) => tx.id));
  const lineItemIds = (txs: InventoryTransaction[]) =>
    new Set(txs.flatMap((tx) => tx.items.map((line) => line.itemId)));
  const failedItemIds = lineItemIds(txsToPush.filter((tx) => failedIds.has(tx.id)));
  const pushedItemIds = lineItemIds(pushed);
  const isAdmin = client.authStore.record?.role === 'admin';
  const itemsToSync = planItemPush(
    items,
    serverRows,
    transactions.filter((tx) => !failedIds.has(tx.id)),
    knownBeforePush,
    toPocketBaseId,
    isAdmin ? undefined : MEMBER_ITEM_FIELDS,
    !isAdmin &&
      resolveMemberPermissions(
        { role: 'mitglied', id: client.authStore.record?.id },
        settings.memberPermissions,
        false,
        settings.memberOverrides,
      ).canCreateItems,
    edits,
  ).filter(
    // Ein Artikel, dessen Buchung nicht ankam, bleibt wie auf dem Server, bis sie ankommt
    // (eine Änderung wie das MHD hängt nicht an der Buchung)
    (item) => !failedItemIds.has(item.id) || pushedItemIds.has(item.id) || Boolean(edits[item.id]),
  );

  const itemOutcomes = await Promise.allSettled(
    itemsToSync.map((item) =>
      upsertPocketBaseRecord(
        client,
        'keller_items',
        toPocketBaseId(item.id),
        {
          name: item.name,
          category: item.category,
          quantity: item.quantity,
          updated_at: item.updatedAt || now,
          payload: item,
        },
        existingItemIds,
      ),
    ),
  );
  const settledEdits: ItemEdits = {};
  const rejectedEdits: string[] = [];
  let itemError: unknown = null;
  itemOutcomes.forEach((outcome, i) => {
    const item = itemsToSync[i];
    const edit = edits[item.id];
    if (outcome.status === 'rejected') {
      if (!edit || isTemporaryError(outcome.reason) || outcome.reason.status === 401) {
        itemError ??= outcome.reason;
        return;
      }
      // Endgültig abgelehnt: nicht bei jedem Abgleich neu versuchen
      rejectedEdits.push(item.name);
    }
    if (edit) settledEdits[item.id] = edit;
  });
  clearItemEdits(settledEdits);
  if (itemError) throw itemError;

  // Ohne Empfang bricht der Abgleich ab, die Buchungen bleiben offen und gehen beim nächsten Mal hoch
  if (temporaryError && pushed.length === 0 && rejected.size === 0) throw temporaryError;
  return { pushed, rejected, rejectedEdits };
}

/** Was von einer Buchung auf den Server geht. Wer sie angelegt hat, setzt der Server selbst. */
function txPayload(tx: InventoryTransaction): InventoryTransaction {
  const payload: InventoryTransaction = { ...tx, synced: true };
  delete payload.createdBy;
  delete payload.syncError;
  return payload;
}

export async function deleteItemFromPocketBase(
  settings: AppSettings,
  itemId: string,
): Promise<void> {
  const client = getPocketBaseClient(settings);
  if (!client || !navigator.onLine) return;
  try {
    await client.collection('keller_items').delete(toPocketBaseId(itemId), { requestKey: null });
  } catch {
    // Ignorieren, falls der Artikel noch nicht in PocketBase existierte
  }
}

export async function deleteTransactionFromPocketBase(
  settings: AppSettings,
  txId: string,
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
 * Entfernt Buchungen vom Server (Logbuch abschließen). Gibt die IDs zurück, die nicht entfernt werden
 * konnten. Eine Buchung, die es auf dem Server nicht gibt, gilt als entfernt.
 */
export async function deleteTransactionsFromPocketBase(
  settings: AppSettings,
  txIds: string[],
  onProgress?: (done: number) => void,
): Promise<string[]> {
  const client = getPocketBaseClient(settings);
  if (!client || !navigator.onLine) return txIds;
  const failed: string[] = [];
  let done = 0;
  for (let i = 0; i < txIds.length; i += 10) {
    await Promise.all(
      txIds.slice(i, i + 10).map(async (id) => {
        try {
          await client
            .collection('keller_transactions')
            .delete(toPocketBaseId(id), { requestKey: null });
        } catch (err) {
          if ((err as { status?: number })?.status !== 404) failed.push(id);
        }
        done += 1;
      }),
    );
    onProgress?.(done);
  }
  return failed;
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
