import { AppSettings, InventoryItem, InventoryTransaction } from '../types';
import {
  DEFAULT_ALLOWED_MEMBERS,
  DEFAULT_ITEMS,
  DEFAULT_SETTINGS,
  DEFAULT_TRANSACTIONS,
} from '../data/defaultData';
import { normalizePocketBaseUrl, TxPullCursor } from '../utils/pocketbaseSync';
import { cleanItems, cleanTransactions } from '../logic/inventory';
import { upgradeCategories } from '../logic/categories';
import type { ActiveTab } from '../components/Header';
import { mirrorToDevice } from '../utils/apple';

/** Alles, was die App auf dem Gerät speichert (Offline-First im Keller) */
export const STORAGE_KEYS = {
  ITEMS: 'vk_inventory_items_v2',
  TRANSACTIONS: 'vk_inventory_transactions_v2',
  SETTINGS: 'vk_app_settings_v1',
  ACTIVE_TAB: 'vk_active_tab_v1',
  LAST_PERSON_NAME: 'vk_last_person_name',
  ITEM_EDITS: 'vk_item_edits_v1',
  TX_PULL_CURSOR: 'vk_tx_pull_cursor_v1',
};

/** Frühere Versionen haben Anmeldung und Admin-Entsperrung lokal gespeichert. Das gilt nicht mehr. */
const LEGACY_STORAGE_KEYS = [
  'vk_logged_in_member_v1',
  'vk_admin_unlocked_v1',
  'vk_inventory_items_v1',
  'vk_inventory_transactions_v1',
];

/** Diese Felder standen früher in den Einstellungen und werden nicht mehr gespeichert */
export const LEGACY_SECRET_FIELDS = [
  'adminPassword',
  'adminUsername',
  'adminEmail',
  'twoFactor',
  'totpEnabled',
  'totpSecret',
  'totpBackupCodes',
  'adminDashboardUsernames',
  'memberAccounts',
  // KI-Texterkennung wurde entfernt, ein alter Schlüssel soll nicht auf dem Gerät bleiben
  'aiProvider',
  'aiApiKey',
];

/** Davon hält die Apple-App eine Zweitkopie. Ohne TX_PULL_CURSOR holt sie danach einfach alles neu. */
const MIRRORED_KEYS = [
  STORAGE_KEYS.ITEMS,
  STORAGE_KEYS.TRANSACTIONS,
  STORAGE_KEYS.ITEM_EDITS,
  STORAGE_KEYS.SETTINGS,
];

const TABS: ActiveTab[] = ['booking', 'inventory', 'kellerliste', 'history', 'shopping', 'admin'];

function readJson<T>(key: string): T | null {
  const saved = localStorage.getItem(key);
  return saved ? (JSON.parse(saved) as T) : null;
}

/** Schreibt einen Wert. Ein voller oder gesperrter Speicher darf die App nicht anhalten. */
export function saveToStorage(key: string, value: unknown): void {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  try {
    localStorage.setItem(key, text);
  } catch {
    // Ignorieren: beim nächsten Speichern neuer Versuch
  }
  if (MIRRORED_KEYS.includes(key)) mirrorToDevice(key, text);
}

export function removeLegacyStorage(): void {
  try {
    LEGACY_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignorieren
  }
}

export function loadActiveTab(): ActiveTab {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.ACTIVE_TAB) as ActiveTab | null;
    return saved && TABS.includes(saved) ? saved : 'booking';
  } catch {
    return 'booking';
  }
}

/** Stellplatz aus einem QR-Link (?loc=…) */
export function readScannedLocationFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('loc') || params.get('location') || params.get('stellplatz') || null;
  } catch {
    return null;
  }
}

/** Entfernt bekannte Link-Parameter aus der Adresszeile, damit ein Neuladen sie nicht erneut anwendet */
function clearUrlParams(params: URLSearchParams): void {
  const known = ['dbUrl', 'club', 'loc', 'location', 'stellplatz'];
  if (known.some((k) => params.get(k))) {
    window.history.replaceState({}, document.title, window.location.pathname);
  }
}

/** Gespeicherte Einstellungen, bereinigt um alte Felder und ergänzt um Standardwerte */
export function loadSettings(): AppSettings {
  try {
    const parsed: AppSettings & Record<string, unknown> = {
      ...DEFAULT_SETTINGS,
      ...(readJson<Partial<AppSettings>>(STORAGE_KEYS.SETTINGS) ?? {}),
    };

    if (!parsed.pocketbaseUrl) {
      parsed.pocketbaseUrl = DEFAULT_SETTINGS.pocketbaseUrl;
    }
    if (!Array.isArray(parsed.allowedMembers) || parsed.allowedMembers.length === 0) {
      parsed.allowedMembers = DEFAULT_ALLOWED_MEMBERS;
    }
    for (const field of LEGACY_SECRET_FIELDS) delete parsed[field];
    if (!Array.isArray(parsed.projectLists)) parsed.projectLists = [];
    if (Array.isArray(parsed.categories)) {
      parsed.categories = upgradeCategories(parsed.categories).categories;
    }

    // Aus einem Einladungslink wird nur der Vereinsname übernommen. Eine Server-Adresse (?dbUrl=)
    // bewusst nicht: Sonst könnte ein fremder Link die Anmeldung auf einen anderen Server umleiten.
    const params = new URLSearchParams(window.location.search);
    const clubParam = params.get('club');
    if (clubParam) parsed.clubName = clubParam;
    parsed.pocketbaseUrl = normalizePocketBaseUrl(parsed.pocketbaseUrl);

    saveToStorage(STORAGE_KEYS.SETTINGS, parsed);
    clearUrlParams(params);
    return parsed;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function loadItems(): InventoryItem[] {
  try {
    return cleanItems(readJson<InventoryItem[]>(STORAGE_KEYS.ITEMS) ?? DEFAULT_ITEMS);
  } catch {
    return DEFAULT_ITEMS;
  }
}

export function loadTransactions(): InventoryTransaction[] {
  try {
    return cleanTransactions(
      readJson<InventoryTransaction[]>(STORAGE_KEYS.TRANSACTIONS) ?? DEFAULT_TRANSACTIONS,
    );
  } catch {
    return DEFAULT_TRANSACTIONS;
  }
}

/** Stand des letzten Abholens der Buchungen (siehe pullFromPocketBase) */
export function loadTxPullCursor(): TxPullCursor | null {
  try {
    const cursor = readJson<TxPullCursor>(STORAGE_KEYS.TX_PULL_CURSOR);
    return cursor && typeof cursor.updated === 'string' ? cursor : null;
  } catch {
    return null;
  }
}

export function saveTxPullCursor(cursor: TxPullCursor | null): void {
  try {
    if (cursor) saveToStorage(STORAGE_KEYS.TX_PULL_CURSOR, cursor);
    else localStorage.removeItem(STORAGE_KEYS.TX_PULL_CURSOR);
  } catch {
    // Ignorieren: dann holt die App beim nächsten Mal alles
  }
}
