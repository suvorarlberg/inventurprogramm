import type { InventoryItem } from '../types';

/**
 * Änderungen an Artikeln (MHD, Stellplatz, Füllstand, Name …), die noch nicht sicher auf dem Server
 * sind. Gemerkt werden nur die geänderten Felder. So überschreibt ein Handy, das länger ohne Empfang
 * war, nicht den Bestand, den andere inzwischen gebucht haben.
 */
export interface ItemEdit {
  /** Geänderte Felder. `null` heißt: Feld wurde geleert (undefined überlebt das Speichern nicht). */
  fields: Record<string, unknown>;
  updatedAt: string;
  /** Auf diesem Gerät neu angelegt, der Server kennt den Artikel noch nicht */
  isNew?: boolean;
}
export type ItemEdits = Record<string, ItemEdit>;

/** Ergänzt die gemerkten Änderungen um alles, was sich zwischen zwei Ständen geändert hat */
export function recordEdits(
  edits: ItemEdits,
  before: InventoryItem[],
  after: InventoryItem[],
  now: string,
): ItemEdits {
  const next = { ...edits };
  const old = new Map(before.map((i) => [i.id, i]));
  for (const item of after) {
    const prev = old.get(item.id);
    old.delete(item.id);
    if (prev === item) continue;
    const a = (prev ?? {}) as Record<string, unknown>;
    const b = item as unknown as Record<string, unknown>;
    const fields: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (key === 'id' || key === 'updatedAt') continue;
      if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) fields[key] = b[key] ?? null;
    }
    if (Object.keys(fields).length === 0) continue;
    next[item.id] = {
      fields: { ...next[item.id]?.fields, ...fields },
      updatedAt: now,
      ...(!prev || next[item.id]?.isNew ? { isNew: true } : {}),
    };
  }
  // Gelöschte Artikel haben nichts mehr hochzuladen
  for (const id of old.keys()) delete next[id];
  return next;
}

/** Wurde der Bestand von Hand geändert, zählen spätere Buchungen auf dem Gerät mit */
export function followQuantity(edits: ItemEdits, items: InventoryItem[]): ItemEdits {
  let next = edits;
  for (const item of items) {
    const edit = next[item.id];
    if (!edit || !('quantity' in edit.fields) || edit.fields.quantity === item.quantity) continue;
    next = { ...next, [item.id]: { ...edit, fields: { ...edit.fields, quantity: item.quantity } } };
  }
  return next;
}

/** Legt eine gemerkte Änderung über einen Artikel */
export function applyEdit(item: InventoryItem, edit: ItemEdit): InventoryItem {
  const result = { ...item } as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(edit.fields)) {
    if (value === null) delete result[key];
    else result[key] = value;
  }
  if (!(new Date(item.updatedAt).getTime() > new Date(edit.updatedAt).getTime())) {
    result.updatedAt = edit.updatedAt;
  }
  return result as unknown as InventoryItem;
}

/** Stand vom Server plus die Änderungen, die dort noch fehlen */
export function applyEdits(remote: InventoryItem[], edits: ItemEdits): InventoryItem[] {
  if (Object.keys(edits).length === 0) return remote;
  const known = new Set(remote.map((i) => i.id));
  const created = Object.entries(edits)
    .filter(([id, edit]) => edit.isNew && !known.has(id))
    .map(([id, edit]) => applyEdit({ id } as InventoryItem, edit));
  const merged = remote.map((i) => (edits[i.id] ? applyEdit(i, edits[i.id]) : i));
  return created.length > 0
    ? [...merged, ...created].sort((a, b) => a.name.localeCompare(b.name, 'de'))
    : merged;
}

/** Entfernt erledigte Änderungen. Was inzwischen noch einmal geändert wurde, bleibt offen. */
export function withoutEdits(edits: ItemEdits, done: ItemEdits): ItemEdits {
  return Object.fromEntries(Object.entries(edits).filter(([id, edit]) => done[id] !== edit));
}

/** Änderungen an Artikeln, die es auf dem Server nicht mehr gibt (dort gelöscht) */
export function editsOfDeletedItems(edits: ItemEdits, remote: InventoryItem[]): ItemEdits {
  const known = new Set(remote.map((i) => i.id));
  return Object.fromEntries(
    Object.entries(edits).filter(([id, edit]) => !edit.isNew && !known.has(id)),
  );
}
