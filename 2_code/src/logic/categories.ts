import type { CategoryInfo, UnitProfile } from '../types';

/** Alte Standardwerte der Kategorie „Küche, Gewürze & Zutaten“ (bis Dezember 2026) */
const OLD_KITCHEN_LABEL = 'Küche, Gewürze & Zutaten';

/** Gleicher Name, ohne Rücksicht auf Groß- und Kleinschreibung und Leerzeichen am Rand */
export function sameLabel(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase('de') === b.trim().toLocaleLowerCase('de');
}

/**
 * Bringt gespeicherte Kategorien auf den aktuellen Stand. Bisher nur: „Küche, Gewürze & Zutaten“
 * heißt jetzt „Lebensmittel“ und zählt in Stück. Wurde die Kategorie schon umbenannt, bleibt sie,
 * ebenso, wenn es schon eine eigene Kategorie „Lebensmittel“ gibt (sonst stünde der Name doppelt da).
 * Eine alte Getränke-Kategorie ohne Einheiten-Vorgabe wird zur Flaschen/Liter-Kategorie.
 */
export function upgradeCategories(categories: CategoryInfo[]): {
  categories: CategoryInfo[];
  changed: boolean;
} {
  let changed = false;
  const hasOwnFood = categories.some(
    (cat) => cat.id !== 'spices_kitchen' && sameLabel(cat.label, 'Lebensmittel'),
  );
  const next = categories.map((cat) => {
    if (cat.id === 'spices_kitchen' && cat.label === OLD_KITCHEN_LABEL && !hasOwnFood) {
      changed = true;
      return {
        ...cat,
        label: 'Lebensmittel',
        shortLabel: 'Lebensmittel',
        description: 'Lebensmittel, Zutaten, Gewürze',
        defaultUnit: 'Stück',
        defaultUnitProfile: 'piece' as UnitProfile,
        defaultAllowFractions: false,
        requiresExpiryDate: true,
      };
    }
    // Ältere Fassungen der Getränke-Kategorie („Getränke & Lebensmittel“) kennen noch keine
    // Einheiten-Vorgabe, ebenso selbst angelegte Getränke-Kategorien. Ohne sie fehlen Flaschen
    // und Liter überall, also nachtragen.
    const looksLikeDrinks =
      cat.id === 'drinks_food' || /getränk/i.test(`${cat.label} ${cat.shortLabel || ''}`);
    if (looksLikeDrinks && !cat.defaultUnitProfile) {
      changed = true;
      return {
        ...cat,
        label: cat.label === 'Getränke & Lebensmittel' ? 'Getränke & Flaschen' : cat.label,
        shortLabel: cat.shortLabel === 'Getränke & Essen' ? 'Getränke' : cat.shortLabel,
        defaultUnit: 'Flasche',
        defaultUnitProfile: 'beverage' as UnitProfile,
        defaultAllowFractions: true,
        requiresExpiryDate: true,
      };
    }
    return cat;
  });
  return { categories: next, changed };
}

/** Was eine Kategorie für einen neuen Artikel vorgibt */
export interface CategoryPreset {
  unitProfile: UnitProfile;
  unit: string;
  allowFractions: boolean;
  isReturnable: boolean;
  /** MHD wird gleich im Formular abgefragt */
  requiresExpiryDate: boolean;
}

export function categoryPreset(cat: CategoryInfo | undefined): CategoryPreset {
  const unitProfile: UnitProfile =
    cat?.defaultUnitProfile || (cat?.defaultReturnable ? 'piece' : 'consumable');
  return {
    unitProfile,
    unit: unitProfile === 'beverage' ? 'Flasche' : cat?.defaultUnit || 'Stück',
    allowFractions: Boolean(cat?.defaultAllowFractions),
    isReturnable: Boolean(cat?.defaultReturnable),
    requiresExpiryDate: Boolean(cat?.requiresExpiryDate),
  };
}

/** Kurzbeschreibung der Voreinstellungen für die Kategorie-Auswahl */
export function describePreset(cat: CategoryInfo): string {
  const p = categoryPreset(cat);
  const parts: string[] = [];
  parts.push(p.unitProfile === 'beverage' ? 'Flaschen/Kisten' : p.unit);
  if (p.requiresExpiryDate) parts.push('MHD');
  if (p.allowFractions && p.unitProfile !== 'beverage') parts.push('Teilmengen');
  if (p.isReturnable) parts.push('Leihgerät');
  return parts.join(' · ');
}

export function isBeverageCategory(cat: CategoryInfo | undefined): boolean {
  return cat?.defaultUnitProfile === 'beverage';
}
