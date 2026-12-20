import { describe, expect, it } from 'vitest';
import {
  applyCategory,
  buildItemsFromDraft,
  checkDraft,
  draftFromItem,
  emptyDraft,
} from '../logic/itemDraft';
import { isBeverageCategory, upgradeCategories } from '../logic/categories';
import { CATEGORIES } from '../data/defaultData';
import type { CategoryInfo } from '../types';

const cats = CATEGORIES;
const drinks = cats.find((c) => c.id === 'drinks_food')!;
const tools = cats.find((c) => c.id === 'equipment')!;
let n = 0;
const opts = (items = [] as never[]) => ({
  original: null,
  items,
  categories: cats,
  now: 'NOW',
  newId: () => `id${++n}`,
});

describe('Artikel-Formular', () => {
  it('Kategorie setzt alle Voreinstellungen', () => {
    const d = applyCategory(emptyDraft(drinks), tools);
    expect(d.unit).toBe('Stück');
    expect(d.isReturnable).toBe(true);
    expect(d.unitProfile).toBe('piece');
    const back = applyCategory(d, drinks);
    expect(back.unitProfile).toBe('beverage');
    expect(back.isReturnable).toBe(false);
    expect(back.drinkRows).toHaveLength(1);
  });

  it('Getränk mit zwei Flaschengrößen und Kiste', () => {
    const d = {
      ...emptyDraft(drinks),
      name: 'Cola',
      minLiters: '10',
      drinkRows: [
        { bottles: '12', liters: '1,5', crateUnit: 'Kiste', perCrate: '6' },
        { bottles: '6', liters: '2', crateUnit: '', perCrate: '' },
      ],
    };
    expect(checkDraft(d).ok).toBe(true);
    const { upserts } = buildItemsFromDraft(d, opts());
    expect(upserts.map((u) => u.name)).toEqual(['Cola 1,5 L', 'Cola 2 L']);
    expect(upserts[0]).toMatchObject({
      unit: 'Kiste',
      subUnit: 'Flasche',
      subUnitsPerUnit: 6,
      quantity: 2,
    });
    expect(upserts[1]).toMatchObject({ unit: 'Flasche', quantity: 6, litersPerBottle: 2 });
    expect(upserts[0].drinkGroupId).toBe(upserts[1].drinkGroupId);
    expect(upserts[1].drinkGroupMinLiters).toBe(10);

    // Bearbeiten: eine Größe entfernen
    const draft = draftFromItem(upserts[1], upserts, cats);
    expect(draft.name).toBe('Cola');
    expect(draft.drinkRows).toHaveLength(2);
    const edited = { ...draft, drinkRows: draft.drinkRows.slice(1) };
    const res = buildItemsFromDraft(edited, { ...opts(upserts as never[]), original: upserts[1] });
    expect(res.deleteIds).toEqual([upserts[0].id]);
    expect(res.upserts[0].id).toBe(upserts[1].id);
  });

  it('Getränk braucht Liter pro Flasche', () => {
    const d = { ...emptyDraft(drinks), name: 'Cola' };
    expect(checkDraft(d).ok).toBe(false);
  });

  it('Leihgerät: Mindestbestand = Bestand', () => {
    const d = { ...emptyDraft(tools), name: 'Bierbank', quantity: '8', minStock: '2' };
    expect(buildItemsFromDraft(d, opts()).upserts[0].minStock).toBe(8);
  });
});

describe('Kategorien', () => {
  it('benennt Küche & Gewürze in Lebensmittel um', () => {
    const old: CategoryInfo = {
      id: 'spices_kitchen',
      label: 'Küche, Gewürze & Zutaten',
      shortLabel: 'Küche & Gewürze',
      description: '',
      color: 'rose',
      defaultUnit: 'Dose',
      defaultUnitProfile: 'spice_bulk',
    };
    const res = upgradeCategories([old]);
    expect(res.changed).toBe(true);
    expect(res.categories[0]).toMatchObject({ label: 'Lebensmittel', defaultUnit: 'Stück' });
    expect(upgradeCategories(res.categories).changed).toBe(false);
  });

  it('macht aus einer alten Getränke-Kategorie ohne Vorgabe eine Flaschen/Liter-Kategorie', () => {
    const old: CategoryInfo = {
      id: 'drinks_food',
      label: 'Getränke & Lebensmittel',
      shortLabel: 'Getränke & Essen',
      description: 'Kisten, Einzelflaschen, Kaffee, Snacks',
      color: 'amber',
    };
    const res = upgradeCategories([old]);
    expect(res.changed).toBe(true);
    expect(isBeverageCategory(res.categories[0])).toBe(true);
    expect(res.categories[0]).toMatchObject({
      label: 'Getränke & Flaschen',
      defaultUnit: 'Flasche',
    });
    expect(upgradeCategories(res.categories).changed).toBe(false);
  });

  it('erkennt auch eine selbst angelegte Getränke-Kategorie', () => {
    const own: CategoryInfo = {
      id: 'cat_123',
      label: 'Getränke',
      shortLabel: 'Getränke',
      description: '',
      color: 'amber',
    };
    expect(isBeverageCategory(upgradeCategories([own]).categories[0])).toBe(true);
  });
});
