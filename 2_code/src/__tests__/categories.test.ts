import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../data/defaultData';
import {
  categoryToEdit,
  editCategory,
  freeCategoryId,
  upgradeCategories,
} from '../logic/categories';
import type { CategoryInfo } from '../types';
import { parseInventoryCsv } from '../utils/csvHelper';

const deko: CategoryInfo = {
  id: 'cat-deko',
  label: 'Deko',
  shortLabel: 'Deko',
  description: '',
  color: 'violet',
};
const cats = [...CATEGORIES, deko];

function edited(id: string, change: Partial<ReturnType<typeof categoryToEdit>>) {
  const cat = cats.find((c) => c.id === id)!;
  const result = editCategory(cats, id, { ...categoryToEdit(cat), ...change });
  if ('error' in result) throw new Error(result.error);
  return result.categories;
}

describe('Kategorien bearbeiten', () => {
  it('benennt um und lässt ID, Reihenfolge und andere Kategorien gleich', () => {
    const next = edited('cat-deko', { label: ' Party ' });
    expect(next.map((c) => c.id)).toEqual(cats.map((c) => c.id));
    expect(next.at(-1)).toMatchObject({ id: 'cat-deko', label: 'Party', shortLabel: 'Party' });
    expect(next.slice(0, -1)).toEqual(CATEGORIES);
  });

  it('ändert ohne Eingabe nichts an den mitgelieferten Kategorien', () => {
    for (const cat of CATEGORIES) {
      const same = edited(cat.id, {}).find((c) => c.id === cat.id)!;
      expect(categoryToEdit(same)).toEqual(categoryToEdit(cat));
      expect(same.shortLabel).toBe(cat.shortLabel);
      expect(same.defaultUnitProfile).toBe(cat.defaultUnitProfile);
    }
  });

  it('ändert die Vorgaben, Getränke bleiben bei Flaschen', () => {
    const next = edited('cat-deko', { unit: 'Rolle', isReturnable: true });
    expect(next.at(-1)).toMatchObject({ defaultUnit: 'Rolle', defaultReturnable: true });
    const drinks = edited('drinks_food', { label: 'Bar', unit: 'Stück' })[0];
    expect(drinks).toMatchObject({ defaultUnit: 'Flasche', defaultUnitProfile: 'beverage' });
  });

  it('macht aus einer umbenannten Kategorie nicht am Namen Flaschen', () => {
    const next = edited('cat-deko', { label: 'Getränkezubehör' });
    expect(upgradeCategories(next).changed).toBe(false);
  });

  it('lehnt leere und doppelte Namen ab', () => {
    const edit = categoryToEdit(deko);
    expect(editCategory(cats, deko.id, { ...edit, label: ' ' })).toHaveProperty('error');
    expect(editCategory(cats, deko.id, { ...edit, label: 'lebensmittel' })).toHaveProperty('error');
    expect(editCategory(cats, 'weg', edit)).toHaveProperty('error');
  });

  it('vergibt nach dem Umbenennen keine ID doppelt', () => {
    const next = edited('cat-deko', { label: 'Party' });
    expect(freeCategoryId(next, 'cat-deko')).toBe('cat-deko-2');
    // Eine frühere CSV-Datei mit dem alten Namen trifft weiter dieselbe Kategorie
    const csv = 'Name;Kategorie;Bestand (Haupteinheit)\nGirlande;Deko;3';
    const imported = parseInventoryCsv(csv, [], next);
    expect(imported.categories).toHaveLength(next.length);
    expect(imported.items[0]).toMatchObject({ category: 'cat-deko', categoryLabel: 'Party' });
  });
});
