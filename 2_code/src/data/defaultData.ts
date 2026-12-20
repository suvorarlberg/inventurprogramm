import {
  CategoryInfo,
  InventoryItem,
  AppSettings,
  InventoryTransaction,
  MemberAccount,
  MemberPermissions,
} from '../types';

export const DEFAULT_MEMBER_PERMISSIONS: MemberPermissions = {
  canViewInventory: true,
  canViewKellerlisten: true,
  canViewHistory: true,
  canViewShoppingList: true,
  canBook: true,
  canRestock: true,
  canDoInitialInventory: false,
  canCreateItems: false,
  canDownloadApp: false,
};

export const ADMIN_FULL_PERMISSIONS: MemberPermissions = {
  canViewInventory: true,
  canViewKellerlisten: true,
  canViewHistory: true,
  canViewShoppingList: true,
  canBook: true,
  canRestock: true,
  canDoInitialInventory: true,
  canCreateItems: true,
  canDownloadApp: true,
};

/** Rechte eines Kontos: Admins dürfen alles, Mitglieder das, was der Admin für die Rolle festlegt. */
export function resolveMemberPermissions(
  account?: (Pick<MemberAccount, 'role'> & { id?: string }) | null,
  memberPermissions?: Partial<MemberPermissions>,
  adminCanDownloadApp = false,
  memberOverrides?: Record<string, Partial<MemberPermissions>>,
): MemberPermissions {
  // Die Android-App ist vorerst stillgelegt und lässt sich auch für Admins ausblenden
  if (account?.role === 'admin')
    return { ...ADMIN_FULL_PERMISSIONS, canDownloadApp: adminCanDownloadApp };
  const own = account?.id ? memberOverrides?.[account.id] : undefined;
  return { ...DEFAULT_MEMBER_PERMISSIONS, ...(memberPermissions || {}), ...(own || {}) };
}

export const CATEGORIES: CategoryInfo[] = [
  {
    id: 'drinks_food',
    label: 'Getränke & Flaschen',
    shortLabel: 'Getränke',
    description: 'Flaschen mit Literangabe, optional in Kisten oder Paletten',
    color: 'amber',
    requiresExpiryDate: true,
    defaultAllowFractions: true,
    defaultUnit: 'Flasche',
    defaultUnitProfile: 'beverage',
  },
  {
    id: 'spices_kitchen',
    label: 'Lebensmittel',
    shortLabel: 'Lebensmittel',
    description: 'Lebensmittel, Zutaten, Gewürze',
    color: 'rose',
    requiresExpiryDate: true,
    defaultAllowFractions: false,
    defaultUnit: 'Stück',
    defaultUnitProfile: 'piece',
  },
  {
    id: 'consumables',
    label: 'Verbrauchsmaterial',
    shortLabel: 'Verbrauch',
    description: 'Müllsäcke, Klebeband, Servietten, Reinigungsmittel',
    color: 'emerald',
    defaultAllowFractions: true,
    defaultUnit: 'Packung',
    defaultUnitProfile: 'consumable',
  },
  {
    id: 'equipment',
    label: 'Werkzeug, Technik & Inventar',
    shortLabel: 'Werkzeug & Technik',
    description: 'Leihgeräte, Bierzeltgarnituren, Kabel, Technik (wird zurückgebracht)',
    color: 'sky',
    defaultReturnable: true,
    defaultAllowFractions: false,
    defaultUnit: 'Stück',
    defaultUnitProfile: 'piece',
  },
];

export const DEFAULT_ALLOWED_MEMBERS: string[] = [
  'Vorname01 Nachname01',
  'Vorname02 Nachname02',
  'Vorname03 Nachname03',
  'Vorname04 Nachname04',
  'Vorname05 Nachname05',
  'Vorname06 Nachname06',
  'Vorname07 Nachname07',
  'Vorname08 Nachname08',
  'Vorname09 Nachname09',
  'Vorname10 Nachname10',
  'Vorname11 Nachname11',
  'Vorname12 Nachname12',
  'Vorname13 Nachname13',
  'Vorname14 Nachname14',
  'Vorname15 Nachname15',
  'Vorname16 Nachname16',
  'Vorname17 Nachname17',
  'Vorname18 Nachname18',
  'Vorname19 Nachname19',
  'Vorname20 Nachname20',
  'Vorname21 Nachname21',
  'Vorname22 Nachname22',
  'Vorname23 Nachname23',
  'Vorname24 Nachname24',
  'Vorname25 Nachname25',
  'Vorname26 Nachname26',
  'Vorname27 Nachname27',
  'Vorname28 Nachname28',
];

/**
 * Erzeugt aus einem Vor- und Nachnamen den Benutzernamen nach dem Schema:
 * vorname.nachname@schuelerunion.at
 * (Bei Doppelnamen / Bindestrich im Vor- oder Nachnamen:
 *  vorname1-vorname2.nachname@schuelerunion.at bzw. vorname.nachname1-nachname2@schuelerunion.at)
 */
export function buildMemberUsername(fullName: string): string {
  const cleaned = fullName
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const words = cleaned
    .split(/\s+/)
    .map((w) =>
      w
        .replace(/[^a-z0-9-]+/g, '')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, ''),
    )
    .filter(Boolean);

  if (words.length === 0) {
    return 'mitglied@schuelerunion.at';
  }
  if (words.length === 1) {
    return `${words[0]}@schuelerunion.at`;
  }

  const lastName = words[words.length - 1];
  const firstNames = words.slice(0, -1).join('-');
  return `${firstNames}.${lastName}@schuelerunion.at`;
}

/**
 * Normalisiert einen eingegebenen Benutzernamen für den Login-Vergleich
 * (damit z. B. sowohl "vorname27.nachname27@schuelerunion.at" als auch "vorname27.nachname27@schuelerunion.at" akzeptiert wird).
 */
export function normalizeUsernameForComparison(rawUsername: string): string {
  return rawUsername
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '');
}

export const DEFAULT_SETTINGS: AppSettings = {
  clubName: 'Vereinskeller',
  memberPermissions: { ...DEFAULT_MEMBER_PERMISSIONS },
  allowedMembers: DEFAULT_ALLOWED_MEMBERS,
  projectLists: [],
  pocketbaseUrl:
    import.meta.env.VITE_POCKETBASE_URL || 'https://api.keller.schuelerunion-vorarlberg.at',
  aiProvider: 'gemini',
  aiApiKey: '',
  commonEvents: [
    'Sommerfest',
    'Vereinsabend',
    'Arbeitseinsatz',
    'Vorstandssitzung',
    'Turnier / Spieltag',
  ],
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
