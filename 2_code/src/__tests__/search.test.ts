import { describe, expect, it } from 'vitest';
import { rankItems, scoreItem, editDistance } from '../logic/search';
import type { InventoryItem } from '../types';

function item(name: string, extra: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: name,
    name,
    category: 'consumables',
    unit: 'Stück',
    allowFractions: false,
    isReturnable: false,
    quantity: 1,
    minStock: 0,
    aliases: [],
    updatedAt: '',
    ...extra,
  };
}

describe('Suche nach bestem Treffer', () => {
  it('sortiert exakt, Anfang, Wortanfang, enthält', () => {
    const list = [
      item('Verlängerungskabel'),
      item('HDMI-Kabel'),
      item('Kabelbinder'),
      item('Kabel'),
    ];
    expect(rankItems(list, 'kabel').map((i) => i.name)).toEqual([
      'Kabel',
      'Kabelbinder',
      'HDMI-Kabel',
      'Verlängerungskabel',
    ]);
  });

  it('verzeiht Tippfehler', () => {
    expect(scoreItem(item('Bier'), 'Bir')).toBeGreaterThan(0);
    expect(scoreItem(item('Kabeltrommel'), 'kabl')).toBeGreaterThan(0);
    expect(scoreItem(item('Müllsäcke'), 'muellsaecke')).toBeGreaterThan(0);
    expect(scoreItem(item('Bier'), 'xyz')).toBe(0);
  });

  it('Name schlägt Synonym, Synonym schlägt Stellplatz', () => {
    const byName = item('Cola');
    const byAlias = item('Limo', { aliases: ['cola mix'] });
    const byLoc = item('Wasser', { location: 'GER cola-ecke' });
    expect(rankItems([byLoc, byAlias, byName], 'cola').map((i) => i.id)).toEqual([
      'Cola',
      'Limo',
      'Wasser',
    ]);
  });

  it('Tippfehler-Treffer stehen hinter echten Treffern', () => {
    const list = [item('Bier'), item('Birnensaft')];
    expect(rankItems(list, 'bir').map((i) => i.name)).toEqual(['Birnensaft', 'Bier']);
  });

  it('zählt vertauschte Buchstaben als einen Fehler', () => {
    expect(editDistance('bier', 'beir')).toBe(1);
  });
});

describe('Kurze Suchwörter', () => {
  it('„kab“ findet keine Kaffeepads', () => {
    expect(scoreItem(item('Kaffeepads'), 'kab')).toBe(0);
    expect(scoreItem(item('Kabelbinder'), 'kab')).toBeGreaterThan(0);
  });
});
