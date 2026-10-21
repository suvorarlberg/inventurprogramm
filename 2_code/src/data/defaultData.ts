import { CategoryInfo, InventoryItem, AppSettings, InventoryTransaction } from '../types';

export const CATEGORIES: CategoryInfo[] = [
  {
    id: 'drinks_food',
    label: 'Getränke & Lebensmittel',
    shortLabel: 'Getränke & Essen',
    description: 'Kisten, Einzelflaschen, Kaffee, Snacks',
    color: 'amber',
  },
  {
    id: 'consumables',
    label: 'Verbrauchsmaterial',
    shortLabel: 'Verbrauch',
    description: 'Müllsäcke, Klebeband, Servietten, Reinigungsmittel',
    color: 'emerald',
  },
  {
    id: 'equipment',
    label: 'Werkzeug, Technik & Inventar',
    shortLabel: 'Werkzeug & Technik',
    description: 'Leihgeräte, Bierzeltgarnituren, Kabel, Technik (wird zurückgebracht)',
    color: 'sky',
    defaultReturnable: true,
  },
];

export const DEFAULT_ALLOWED_MEMBERS: string[] = [
  'Vorname27 Nachname27',
  'Vorname01 Nachname01',
  'Vorname02 Nachname02',
  'Vorname03 Nachname03',
  'Vorname04 Nachname04',
  'Vorname05 Nachname05',
  'Vorname06 Nachname06',
  'Vorname07 Nachname07',
  'Vorname10 Nachname10',
  'Vorname12 Nachname12',
  'Vorname13 Nachname13',
  'Vorname14 Nachname14',
  'Vorname15 Nachname15',
  'Vorname17 Nachname17',
  'Vorname16 Nachname16',
  'Vorname18 Nachname18',
  'Vorname19 Nachname19',
  'Vorname20 Nachname20',
  'Vorname21 Nachname21',
  'Vorname09 Nachname09',
  'Vorname22 Nachname22',
  'Vorname23 Nachname23',
  'Vorname25 Nachname25',
  'Vorname26 Nachname26',
  'Vorname24 Nachname24',
  'Vorname28 Nachname28',
  'Vorname11 Nachname11',
  'Vorname08 Nachname08',
];

export const DEFAULT_SETTINGS: AppSettings = {
  clubName: 'Vereinskeller',
  adminPassword: 'admin',
  adminEmail: '',
  allowedMembers: DEFAULT_ALLOWED_MEMBERS,
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || 'https://zdduvvluqairhnbdbunk.supabase.co',
  supabaseAnonKey:
    import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_CEjKQudAlYxYtTvykEwDxw_E4KvyUhC',
  aiProvider: 'gemini',
  aiApiKey: '',
  commonEvents: ['Sommerfest', 'Vereinsabend', 'Arbeitseinsatz', 'Vorstandssitzung', 'Turnier / Spieltag'],
  categories: CATEGORIES,
};

// Kein automatisches Beispielinventar – Start mit leerem Kellerbestand
export const DEFAULT_ITEMS: InventoryItem[] = [];

export const DEFAULT_TRANSACTIONS: InventoryTransaction[] = [];

// IDs des früheren Beispielinventars (zum automatischen Bereinigen alter Browser-Caches)
export const LEGACY_DEMO_ITEM_IDS = new Set([
  'item-bier-pils',
  'item-cola-mix',
  'item-wasser-sprudel',
  'item-apfelschorle',
  'item-kaffee',
  'item-gaffa-tape',
  'item-muellsaecke',
  'item-servietten',
  'item-spuelmittel',
  'item-kuechenrolle',
  'item-bierzeltgarnitur',
  'item-kabeltrommel',
  'item-akkuschrauber',
  'item-musikbox',
  'item-stehtisch',
]);

export const LEGACY_DEMO_TX_IDS = new Set(['tx-demo-1']);
