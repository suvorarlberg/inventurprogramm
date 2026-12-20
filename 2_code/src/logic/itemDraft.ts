import type { CategoryInfo, InventoryItem, SpiceFillLevel, UnitProfile } from '../types';
import { formatGermanNumber, normalizeExpiryDate, roundStock } from '../utils/units';
import { categoryPreset, isBeverageCategory } from './categories';
import { bottlesPerUnit, drinkGroupMembers } from './stock';

/**
 * Entwurf für das Artikel-Formular (neuer Artikel, Bearbeiten, Unterartikel).
 *
 * Getränke werden in Zeilen pro Flaschengröße erfasst. Jede Zeile wird ein eigener Artikel
 * („Cola 1,5 L“, „Cola 2 L“), die Zeilen teilen sich eine drinkGroupId. So bleiben Buchungen,
 * Abgleich und Logbuch wie bisher, und man wählt beim Buchen die Flaschengröße.
 */

export interface DrinkRow {
  /** Vorhandener Artikel dieser Flaschengröße */
  itemId?: string;
  /** Anzahl Flaschen (gesamt, auch bei Kisten) */
  bottles: string;
  /** Liter pro Flasche */
  liters: string;
  /** Leer, „Kiste“ oder „Palette“ */
  crateUnit: string;
  /** Flaschen pro Kiste oder Palette */
  perCrate: string;
}

export interface ItemDraft {
  name: string;
  category: string;
  unitProfile: UnitProfile;
  unit: string;
  subUnit: string;
  subUnitsPerUnit: string;
  allowFractions: boolean;
  isReturnable: boolean;
  isContainer: boolean;
  quantity: string;
  minStock: string;
  location: string;
  expiryDate: string;
  aliases: string;
  openPackLevel: SpiceFillLevel;
  parentItemId: string;
  drinkRows: DrinkRow[];
  minLiters: string;
}

export function emptyDrinkRow(): DrinkRow {
  return { bottles: '', liters: '', crateUnit: '', perCrate: '' };
}

/** Zahl aus einem Eingabefeld, mit Komma oder Punkt. Leer oder Unsinn ergibt NaN. */
export function parseNumber(value: string): number {
  const v = value.trim().replace(/\s/g, '').replace(',', '.');
  if (!v) return NaN;
  return Number(v);
}

function num(value: string, fallback = 0): number {
  const n = parseNumber(value);
  return Number.isFinite(n) ? Math.max(0, n) : fallback;
}

/** Setzt alle Voreinstellungen der Kategorie. Name, Bestand, Stellplatz und Kiste bleiben. */
export function applyCategory(draft: ItemDraft, cat: CategoryInfo | undefined): ItemDraft {
  const preset = categoryPreset(cat);
  const beverage = isBeverageCategory(cat);
  return {
    ...draft,
    category: cat?.id || draft.category,
    unitProfile: preset.unitProfile,
    unit: preset.unit,
    subUnit: '',
    subUnitsPerUnit: '',
    allowFractions: preset.allowFractions,
    isReturnable: preset.isReturnable,
    drinkRows: beverage && draft.drinkRows.length === 0 ? [emptyDrinkRow()] : draft.drinkRows,
  };
}

export function emptyDraft(
  cat: CategoryInfo | undefined,
  parent?: InventoryItem | null,
): ItemDraft {
  return applyCategory(
    {
      name: '',
      category: cat?.id || '',
      unitProfile: 'consumable',
      unit: 'Stück',
      subUnit: '',
      subUnitsPerUnit: '',
      allowFractions: false,
      isReturnable: false,
      isContainer: false,
      quantity: '0',
      minStock: '1',
      location: parent?.location || '',
      expiryDate: '',
      aliases: '',
      openPackLevel: 'full',
      parentItemId: parent?.id || '',
      drinkRows: [],
      minLiters: '',
    },
    cat,
  );
}

function drinkRowFromItem(item: InventoryItem): DrinkRow {
  const per = bottlesPerUnit(item);
  const hasCrate = per > 1;
  return {
    itemId: item.id,
    bottles: formatGermanNumber(roundStock(item.quantity * per)),
    liters: item.litersPerBottle ? formatGermanNumber(item.litersPerBottle) : '',
    crateUnit: hasCrate ? item.unit : '',
    perCrate: hasCrate ? String(per) : '',
  };
}

/** Entwurf aus einem vorhandenen Artikel. Bei Getränken kommen alle Flaschengrößen mit. */
export function draftFromItem(
  item: InventoryItem,
  items: InventoryItem[],
  categories: CategoryInfo[],
): ItemDraft {
  const cat = categories.find((c) => c.id === item.category);
  const beverage =
    isBeverageCategory(cat) || Boolean(item.litersPerBottle) || item.unitProfile === 'beverage';
  const members = item.drinkGroupId ? drinkGroupMembers(items, item.drinkGroupId) : [item];
  return {
    name: item.drinkGroupName || item.name,
    category: item.category,
    unitProfile: beverage ? 'beverage' : item.unitProfile || categoryPreset(cat).unitProfile,
    unit: item.unit,
    subUnit: item.subUnit || '',
    subUnitsPerUnit: item.subUnitsPerUnit ? String(item.subUnitsPerUnit) : '',
    allowFractions: item.allowFractions,
    isReturnable: item.isReturnable,
    isContainer: Boolean(item.isContainer),
    quantity: formatGermanNumber(item.quantity),
    minStock: formatGermanNumber(item.minStock),
    location: item.location || '',
    expiryDate: item.expiryDate || '',
    aliases: item.aliases.join(', '),
    openPackLevel: item.openPackLevel || 'full',
    parentItemId: item.parentItemId || '',
    drinkRows: beverage ? members.map(drinkRowFromItem) : [],
    minLiters:
      item.drinkGroupMinLiters !== undefined ? formatGermanNumber(item.drinkGroupMinLiters) : '',
  };
}

export function isDrinkDraft(draft: ItemDraft): boolean {
  return draft.unitProfile === 'beverage';
}

/** Liter einer Zeile, oder 0 wenn noch etwas fehlt */
export function litersOfRow(row: DrinkRow): number {
  return roundStock(num(row.bottles) * num(row.liters));
}

export interface DraftCheck {
  ok: boolean;
  message?: string;
}

export function checkDraft(draft: ItemDraft): DraftCheck {
  if (!draft.name.trim()) return { ok: false, message: 'Bitte einen Namen eingeben.' };
  if (isDrinkDraft(draft)) {
    if (draft.drinkRows.length === 0) {
      return { ok: false, message: 'Bitte mindestens eine Flaschengröße angeben.' };
    }
    const seen = new Set<number>();
    for (const row of draft.drinkRows) {
      const liters = parseNumber(row.liters);
      if (!Number.isFinite(liters) || liters <= 0) {
        return {
          ok: false,
          message: 'Bitte bei jeder Zeile angeben, wie viel Liter eine Flasche hat.',
        };
      }
      if (seen.has(liters)) {
        return { ok: false, message: 'Jede Flaschengröße darf nur einmal vorkommen.' };
      }
      seen.add(liters);
      if (row.crateUnit && !(num(row.perCrate) > 1)) {
        return {
          ok: false,
          message: `Bitte angeben, wie viele Flaschen in eine ${row.crateUnit} passen.`,
        };
      }
    }
  }
  return { ok: true };
}

function aliasesOf(draft: ItemDraft, name: string): string[] {
  const list = draft.aliases
    .split(',')
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean);
  return list.length > 0 ? list : [name.toLowerCase().split(' ')[0]];
}

export interface DraftResult {
  /** Anzulegende oder zu ändernde Artikel */
  upserts: InventoryItem[];
  /** Flaschengrößen, die aus dem Formular entfernt wurden */
  deleteIds: string[];
}

/**
 * Baut aus dem Entwurf die Artikel. `original`: der bearbeitete Artikel (bei Getränken irgendeine
 * Flaschengröße der Gruppe), sonst null für neue Artikel.
 */
export function buildItemsFromDraft(
  draft: ItemDraft,
  options: {
    original: InventoryItem | null;
    items: InventoryItem[];
    categories: CategoryInfo[];
    now: string;
    newId: () => string;
  },
): DraftResult {
  const { original, items, categories, now, newId } = options;
  const name = draft.name.trim();
  const cat = categories.find((c) => c.id === draft.category);
  const expiryDate = draft.expiryDate.trim()
    ? normalizeExpiryDate(draft.expiryDate.trim())
    : undefined;
  const base = {
    category: draft.category,
    categoryLabel: cat?.label || draft.category,
    location: draft.location.trim() || undefined,
    parentItemId: draft.parentItemId || undefined,
    expiryDate,
    updatedAt: now,
  };

  if (isDrinkDraft(draft)) {
    const groupMembers = original?.drinkGroupId
      ? drinkGroupMembers(items, original.drinkGroupId)
      : original
        ? [original]
        : [];
    const groupId = original?.drinkGroupId || original?.id || newId();
    const minLiters = parseNumber(draft.minLiters);
    const upserts = draft.drinkRows.map((row) => {
      const existing = row.itemId ? items.find((i) => i.id === row.itemId) : undefined;
      const liters = roundStock(num(row.liters));
      const bottles = num(row.bottles);
      const per = row.crateUnit ? Math.round(num(row.perCrate)) : 1;
      const hasCrate = Boolean(row.crateUnit) && per > 1;
      const item: InventoryItem = {
        ...(existing || {}),
        ...base,
        id: existing?.id || newId(),
        name: `${name} ${formatGermanNumber(liters)} L`,
        unitProfile: 'beverage',
        unit: hasCrate ? row.crateUnit : 'Flasche',
        subUnit: hasCrate ? 'Flasche' : undefined,
        subUnitsPerUnit: hasCrate ? per : undefined,
        allowFractions: true,
        isReturnable: false,
        isContainer: undefined,
        quantity: roundStock(hasCrate ? bottles / per : bottles),
        minStock: 0,
        litersPerBottle: liters,
        drinkGroupId: groupId,
        drinkGroupName: name,
        drinkGroupMinLiters: Number.isFinite(minLiters) ? Math.max(0, minLiters) : undefined,
        aliases: aliasesOf(draft, name),
        openPackLevel: undefined,
      };
      return item;
    });
    const keep = new Set(upserts.map((u) => u.id));
    const deleteIds = groupMembers.filter((m) => !keep.has(m.id)).map((m) => m.id);
    return { upserts, deleteIds };
  }

  const factor = parseInt(draft.subUnitsPerUnit, 10);
  const hasSubUnit = Boolean(draft.subUnit.trim() && !isNaN(factor) && factor > 1);
  const quantity = roundStock(num(draft.quantity));
  const item: InventoryItem = {
    ...(original || {}),
    ...base,
    id: original?.id || newId(),
    name,
    unitProfile: draft.unitProfile,
    openPackLevel: draft.unitProfile === 'spice_bulk' ? draft.openPackLevel : undefined,
    unit: draft.unit.trim() || 'Stück',
    subUnit: hasSubUnit ? draft.subUnit.trim() : undefined,
    subUnitsPerUnit: hasSubUnit ? factor : undefined,
    allowFractions: draft.allowFractions,
    isReturnable: draft.isReturnable,
    isContainer: draft.isContainer || undefined,
    quantity,
    // Leihgeräte: Mindestbestand = Bestand
    minStock: draft.isReturnable ? quantity : roundStock(num(draft.minStock)),
    litersPerBottle: undefined,
    drinkGroupId: undefined,
    drinkGroupName: undefined,
    drinkGroupMinLiters: undefined,
    aliases: aliasesOf(draft, name),
  };
  return { upserts: [item], deleteIds: [] };
}
