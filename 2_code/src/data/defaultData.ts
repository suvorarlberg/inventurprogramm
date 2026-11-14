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
};

export const ADMIN_FULL_PERMISSIONS: MemberPermissions = {
  canViewInventory: true,
  canViewKellerlisten: true,
  canViewHistory: true,
  canViewShoppingList: true,
  canBook: true,
  canRestock: true,
  canDoInitialInventory: true,
};

export function resolveMemberPermissions(account?: MemberAccount | null): MemberPermissions {
  if (!account) return DEFAULT_MEMBER_PERMISSIONS;
  if (account.isAdmin) return { ...ADMIN_FULL_PERMISSIONS };
  return {
    ...DEFAULT_MEMBER_PERMISSIONS,
    ...(account.permissions || {}),
  };
}

export function buildAdminAccount(settings?: Partial<AppSettings>): MemberAccount {
  return {
    name: 'Admin',
    username: settings?.adminUsername?.trim() || 'admin@schuelerunion.at',
    password: settings?.adminPassword || 'admin',
    isAdmin: true,
    permissions: { ...ADMIN_FULL_PERMISSIONS },
  };
}

export const CATEGORIES: CategoryInfo[] = [
  {
    id: 'drinks_food',
    label: 'Getränke & Flaschen',
    shortLabel: 'Getränke',
    description: 'Kisten, Einzelflaschen, Kästen, Dosen',
    color: 'amber',
    requiresExpiryDate: true,
    defaultAllowFractions: true,
    defaultUnit: 'Kiste',
    defaultUnitProfile: 'beverage',
  },
  {
    id: 'spices_kitchen',
    label: 'Küche, Gewürze & Zutaten',
    shortLabel: 'Küche & Gewürze',
    description: 'Gewürze, Salz, Zucker, Öle, Soßen (mit Füllstands-Ampel & Vorrat)',
    color: 'rose',
    requiresExpiryDate: true,
    defaultAllowFractions: false,
    defaultUnit: 'Dose',
    defaultUnitProfile: 'spice_bulk',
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
    .map((w) => w.replace(/[^a-z0-9-]+/g, '').replace(/-+/g, '-').replace(/^-|-$/g, ''))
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

/**
 * Erzeugt ein gut lesbares zufälliges Passwort für neu angelegte Personen.
 */
export function generateRandomMemberPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  for (let i = 0; i < 2; i++) {
    part2 += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `SU-${part1}-${part2}`;
}

const INITIAL_PASSWORDS_BY_NAME: Record<string, string> = {
  'Vorname01 Nachname01': 'SU-XXXX-XXXX',
  'Vorname02 Nachname02': 'SU-XXXX-XXXX',
  'Vorname03 Nachname03': 'SU-XXXX-XXXX',
  'Vorname04 Nachname04': 'SU-XXXX-XXXX',
  'Vorname05 Nachname05': 'SU-XXXX-XXXX',
  'Vorname06 Nachname06': 'SU-XXXX-XXXX',
  'Vorname07 Nachname07': 'SU-XXXX-XXXX',
  'Vorname08 Nachname08': 'SU-XXXX-XXXX',
  'Vorname09 Nachname09': 'SU-XXXX-XXXX',
  'Vorname10 Nachname10': 'SU-XXXX-XXXX',
  'Vorname11 Nachname11': 'SU-XXXX-XXXX',
  'Vorname12 Nachname12': 'SU-XXXX-XXXX',
  'Vorname13 Nachname13': 'SU-XXXX-XXXX',
  'Vorname14 Nachname14': 'SU-XXXX-XXXX',
  'Vorname15 Nachname15': 'SU-XXXX-XXXX',
  'Vorname16 Nachname16': 'SU-XXXX-XXXX',
  'Vorname17 Nachname17': 'SU-XXXX-XXXX',
  'Vorname18 Nachname18': 'SU-XXXX-XXXX',
  'Vorname19 Nachname19': 'SU-XXXX-XXXX',
  'Vorname20 Nachname20': 'SU-XXXX-XXXX',
  'Vorname21 Nachname21': 'SU-XXXX-XXXX',
  'Vorname22 Nachname22': 'SU-XXXX-XXXX',
  'Vorname23 Nachname23': 'SU-XXXX-XXXX',
  'Vorname24 Nachname24': 'SU-XXXX-XXXX',
  'Vorname25 Nachname25': 'SU-XXXX-XXXX',
  'Vorname26 Nachname26': 'SU-XXXX-XXXX',
  'Vorname27 Nachname27': 'SU-XXXX-XXXX',
  'Vorname28 Nachname28': 'SU-XXXX-XXXX',
};

export const DEFAULT_MEMBER_ACCOUNTS: MemberAccount[] = DEFAULT_ALLOWED_MEMBERS.map((name) => ({
  name,
  username: buildMemberUsername(name),
  password: INITIAL_PASSWORDS_BY_NAME[name] || 'SU-XXXX-XXXX',
  isAdmin: false,
  permissions: { ...DEFAULT_MEMBER_PERMISSIONS },
}));

/**
 * Stellt sicher, dass für jeden Namen in `allowedMembers` ein vollständiger `MemberAccount`
 * (mit Benutzername nach Schema vorname1-vorname2.nachname@schuelerunion.at, Passwort & Berechtigungen) existiert
 * und gibt die Liste alphabetisch sortiert zurück.
 */
export function reconcileMemberAccounts(
  allowedMembers: string[],
  existingAccounts?: MemberAccount[]
): MemberAccount[] {
  const names =
    Array.isArray(allowedMembers) && allowedMembers.length > 0
      ? allowedMembers
      : DEFAULT_ALLOWED_MEMBERS;
  const accountMap = new Map<string, MemberAccount>();

  for (const def of DEFAULT_MEMBER_ACCOUNTS) {
    accountMap.set(def.name.trim().toLowerCase(), def);
  }
  if (Array.isArray(existingAccounts)) {
    for (const acc of existingAccounts) {
      if (acc && acc.name) {
        accountMap.set(acc.name.trim().toLowerCase(), {
          name: acc.name.trim(),
          username: buildMemberUsername(acc.name),
          password: acc.password?.trim() || generateRandomMemberPassword(),
          isAdmin: Boolean(acc.isAdmin),
          permissions: acc.isAdmin
            ? { ...ADMIN_FULL_PERMISSIONS }
            : { ...DEFAULT_MEMBER_PERMISSIONS, ...(acc.permissions || {}) },
        });
      }
    }
  }

  return names
    .map((rawName) => {
      const cleanName = rawName.trim();
      const existing = accountMap.get(cleanName.toLowerCase());
      if (existing) {
        return {
          name: cleanName,
          username: buildMemberUsername(cleanName),
          password:
            existing.password ||
            INITIAL_PASSWORDS_BY_NAME[cleanName] ||
            generateRandomMemberPassword(),
          isAdmin: Boolean(existing.isAdmin),
          permissions: existing.isAdmin
            ? { ...ADMIN_FULL_PERMISSIONS }
            : { ...DEFAULT_MEMBER_PERMISSIONS, ...(existing.permissions || {}) },
        };
      }
      return {
        name: cleanName,
        username: buildMemberUsername(cleanName),
        password:
          INITIAL_PASSWORDS_BY_NAME[cleanName] || generateRandomMemberPassword(),
        isAdmin: false,
        permissions: { ...DEFAULT_MEMBER_PERMISSIONS },
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

export const DEFAULT_SETTINGS: AppSettings = {
  clubName: 'Vereinskeller',
  adminPassword: 'admin',
  adminUsername: 'admin@schuelerunion.at',
  adminEmail: '',
  adminDashboardUsernames: [],
  allowedMembers: DEFAULT_ALLOWED_MEMBERS,
  memberAccounts: DEFAULT_MEMBER_ACCOUNTS,
  projectLists: [],
  pocketbaseUrl:
    import.meta.env.VITE_POCKETBASE_URL || 'https://api.keller.schuelerunion-vorarlberg.at',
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
