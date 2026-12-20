import type { InventoryItem } from '../types';
import { isItemLowStock, roundStock } from '../utils/units';

/**
 * Bestand und Mindestbestand.
 *
 * - Getränke mit Flaschengrößen bilden eine Gruppe (drinkGroupId). Der Mindestbestand gilt für die
 *   ganze Gruppe in Litern.
 * - Leihgeräte: Mindestbestand = gezählter Bestand. Was gerade verliehen ist, fehlt nicht.
 * - Alles andere: Bestand unter Mindestbestand.
 */

/** Flaschen pro Haupteinheit: 1 bei Flaschen, sonst Flaschen pro Kiste oder Palette */
export function bottlesPerUnit(item: InventoryItem): number {
  return item.subUnitsPerUnit && item.subUnitsPerUnit > 1 ? item.subUnitsPerUnit : 1;
}

/** Liter eines Getränks mit Literangabe, sonst 0 */
export function litersOfItem(item: InventoryItem, quantity = item.quantity): number {
  if (!item.litersPerBottle) return 0;
  return roundStock(quantity * bottlesPerUnit(item) * item.litersPerBottle);
}

/** Alle Flaschengrößen desselben Getränks, kleinste Flasche zuerst */
export function drinkGroupMembers(items: InventoryItem[], groupId: string): InventoryItem[] {
  return items
    .filter((i) => i.drinkGroupId === groupId)
    .sort((a, b) => (a.litersPerBottle || 0) - (b.litersPerBottle || 0));
}

export function drinkGroupLiters(items: InventoryItem[], groupId: string): number {
  return roundStock(
    drinkGroupMembers(items, groupId).reduce((sum, item) => sum + litersOfItem(item), 0),
  );
}

/** „1,5 L“ */
export function formatLiters(liters: number): string {
  return `${roundStock(liters).toLocaleString('de-DE', { maximumFractionDigits: 2 })} L`;
}

/** Ist dieser Artikel knapp? `openOnLoan`: was pro Artikel gerade verliehen ist (Haupteinheit) */
export function isLow(
  item: InventoryItem,
  items: InventoryItem[],
  openOnLoan: Record<string, number> = {},
): boolean {
  if (item.drinkGroupId && item.drinkGroupMinLiters !== undefined) {
    return drinkGroupLiters(items, item.drinkGroupId) < item.drinkGroupMinLiters;
  }
  if (item.isReturnable) {
    return roundStock(item.quantity + (openOnLoan[item.id] || 0)) < item.minStock;
  }
  return isItemLowStock(item);
}

export interface ShoppingLine {
  item: InventoryItem;
  /** Vorschlag in der Haupteinheit des Artikels */
  suggested: number;
  /** Bei Getränken: fehlende Liter der ganzen Gruppe */
  missingLiters?: number;
}

/**
 * Was auf die Einkaufsliste gehört. Bei Getränken stehen alle Flaschengrößen der Gruppe da, der
 * Vorschlag füllt die fehlenden Liter mit der Flaschengröße, von der am meisten da ist.
 */
export function computeShoppingLines(
  items: InventoryItem[],
  openOnLoan: Record<string, number> = {},
): ShoppingLine[] {
  const lines: ShoppingLine[] = [];
  const doneGroups = new Set<string>();

  for (const item of items) {
    if (item.drinkGroupId && item.drinkGroupMinLiters !== undefined) {
      if (doneGroups.has(item.drinkGroupId)) continue;
      doneGroups.add(item.drinkGroupId);
      const members = drinkGroupMembers(items, item.drinkGroupId);
      const missing = roundStock(
        item.drinkGroupMinLiters - drinkGroupLiters(items, item.drinkGroupId),
      );
      if (missing <= 0) continue;
      const main = [...members].sort((a, b) => litersOfItem(b) - litersOfItem(a))[0];
      for (const member of members) {
        let suggested = 0;
        if (member === main && member.litersPerBottle) {
          suggested = Math.ceil(missing / (member.litersPerBottle * bottlesPerUnit(member)));
        }
        lines.push({ item: member, suggested, missingLiters: missing });
      }
      continue;
    }

    if (!isLow(item, items, openOnLoan)) continue;
    const have = item.isReturnable
      ? roundStock(item.quantity + (openOnLoan[item.id] || 0))
      : item.quantity;
    const suggested = Math.max(1, Math.ceil(roundStock(Math.max(1, item.minStock) - have)));
    lines.push({ item, suggested });
  }
  return lines;
}
