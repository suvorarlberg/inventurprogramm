import type {
  CartEntry,
  InventoryItem,
  InventoryTransaction,
  KellerlisteItem,
  KellerlisteProject,
  ReservationPart,
} from '../types';
import { formatStockDisplay, roundStock, toPrimaryUnitQuantity } from '../utils/units';
import { openQuantityOfLine } from './inventory';

/**
 * Reservierungen durch Kellerlisten.
 *
 * Jede geplante Liste reserviert die Mengen, die darauf stehen. Wer zuerst einträgt, bekommt zuerst:
 * Der Bestand wird der Reihe nach verteilt, bis nichts mehr da ist. Erhöht eine Liste später ihre
 * Menge, stellt sich nur der Zuwachs hinten an. Ausgebuchte Listen reservieren nichts mehr.
 */

/** Gleicht Rundungen beim Umrechnen aus (z. B. 1 Flasche = 0,333 Kisten) */
const TOLERANCE = 0.005;

function neededOf(line: KellerlisteItem, item: InventoryItem): number {
  return toPrimaryUnitQuantity(item, line.amount, line.unit);
}

/** Kürzt die Teile von hinten oder verlängert den letzten, bis sie zusammen `needed` ergeben */
function fitParts(parts: ReservationPart[], needed: number): ReservationPart[] {
  const result: ReservationPart[] = [];
  let rest = needed;
  for (const part of parts) {
    if (rest <= 0) break;
    const quantity = Math.min(part.quantity, rest);
    result.push({ at: part.at, quantity });
    rest = roundStock(rest - quantity);
  }
  const last = result[result.length - 1];
  if (last && rest > 0) last.quantity = roundStock(last.quantity + rest);
  return result;
}

/** Listen aus älteren Versionen haben keine Teile. Für sie zählt, wann die Liste angelegt wurde. */
function partsOf(
  project: KellerlisteProject,
  line: KellerlisteItem,
  item: InventoryItem,
): ReservationPart[] {
  const needed = neededOf(line, item);
  const stored = line.reservations?.length
    ? line.reservations
    : [{ at: project.createdAt, quantity: needed }];
  return fitParts(stored, needed);
}

/** Neue Reservierung einer Position, wenn sich ihre Menge ändert */
export function updateReservation(
  lists: KellerlisteProject[],
  project: KellerlisteProject,
  item: InventoryItem,
  nextLine: KellerlisteItem,
  now: string,
): ReservationPart[] {
  const needed = neededOf(nextLine, item);
  const previous = project.items.find((l) => l.itemId === item.id);
  if (!previous) return [{ at: now, quantity: needed }];

  const parts = partsOf(project, previous, item);
  const before = roundStock(parts.reduce((sum, p) => sum + p.quantity, 0));
  if (needed <= before) return fitParts(parts, needed);

  // Hat inzwischen eine andere Liste reserviert, stellt sich der Zuwachs hinter ihr an
  const lastAt = parts[parts.length - 1]?.at ?? '';
  const someoneBehind = lists.some(
    (other) =>
      other.id !== project.id &&
      other.status === 'planned' &&
      other.items.some(
        (l) => l.itemId === item.id && partsOf(other, l, item).some((p) => p.at > lastAt),
      ),
  );
  return someoneBehind || parts.length === 0
    ? [...parts, { at: now, quantity: roundStock(needed - before) }]
    : fitParts(parts, needed);
}

/**
 * Verteilt den Bestand der Reihe nach auf die geplanten Listen (Haupteinheit pro Listen-ID).
 * `alsoId`: Diese Liste zählt auch, wenn sie schon ausgebucht ist. Sie hat dann keine Reservierung
 * mehr und kommt zuletzt dran.
 */
function allocate(
  item: InventoryItem,
  lists: KellerlisteProject[],
  alsoId?: string,
): Map<string, number> {
  const queue = lists
    .filter((p) => p.status === 'planned' || p.id === alsoId)
    .flatMap((p) => {
      const line = p.items.find((l) => l.itemId === item.id);
      if (!line) return [];
      return partsOf(p, line, item).map((part) => ({
        ...part,
        listId: p.id,
        last: p.status === 'booked',
      }));
    })
    .sort(
      (a, b) =>
        Number(a.last) - Number(b.last) ||
        a.at.localeCompare(b.at) ||
        a.listId.localeCompare(b.listId),
    );

  let rest = Math.max(0, item.quantity);
  const granted = new Map<string, number>();
  for (const part of queue) {
    const quantity = Math.min(part.quantity, rest);
    rest = roundStock(rest - quantity);
    granted.set(part.listId, roundStock((granted.get(part.listId) || 0) + quantity));
  }
  return granted;
}

export interface Shortage {
  item: InventoryItem;
  /** Was die Liste braucht und was sie davon bekommt, in der Haupteinheit */
  needed: number;
  available: number;
  /** Andere Listen, die vorher reserviert haben */
  reservedBy: { name: string; person: string; quantity: number }[];
  /** Noch offene Entnahmen dieses Artikels */
  bookedOutBy: { event?: string; person?: string; quantity: number }[];
}

/** Warum diese Position nicht ausgebucht werden kann, oder null, wenn alles da ist */
export function findShortage(
  project: KellerlisteProject,
  line: KellerlisteItem,
  item: InventoryItem,
  lists: KellerlisteProject[],
  transactions: InventoryTransaction[],
): Shortage | null {
  const needed = neededOf(line, item);
  const stock = Math.max(0, item.quantity);

  const granted = allocate(
    item,
    lists.map((p) =>
      p.id === project.id
        ? { ...p, items: [...p.items.filter((l) => l.itemId !== item.id), line] }
        : p,
    ),
    project.id,
  );

  const available = granted.get(project.id) || 0;
  if (needed <= available + TOLERANCE) return null;

  const reservedBy = lists
    .filter((p) => p.id !== project.id && (granted.get(p.id) || 0) > 0)
    .map((p) => ({ name: p.name, person: p.createdBy, quantity: granted.get(p.id)! }));

  // Entnahmen sind nur ein Grund, wenn der Bestand auch ohne Reservierungen nicht reicht
  const bookedOutBy =
    needed <= stock + TOLERANCE
      ? []
      : transactions
          .filter((tx) => tx.type === 'withdraw')
          .flatMap((tx) =>
            tx.items
              .filter((l) => l.itemId === item.id)
              .map((l) => ({
                event: tx.eventName,
                person: tx.personName,
                quantity: openQuantityOfLine(tx, l, item),
              })),
          )
          .filter((entry) => entry.quantity > 0);

  return { item, needed, available, reservedBy, bookedOutBy };
}

/** Alle Positionen einer Liste, die gerade nicht ausgebucht werden können */
export function findShortages(
  project: KellerlisteProject,
  items: InventoryItem[],
  lists: KellerlisteProject[],
  transactions: InventoryTransaction[],
): Shortage[] {
  return project.items.flatMap((line) => {
    const item = items.find((i) => i.id === line.itemId);
    const shortage = item && findShortage(project, line, item, lists, transactions);
    return shortage ? [shortage] : [];
  });
}

/** Die Gründe als kurze Texte, z. B. „1 Stück reserviert für „Sommerfest“ (Anna)“ */
export function shortageReasons({ item, reservedBy, bookedOutBy }: Shortage): string[] {
  const amount = (quantity: number) => formatStockDisplay(item, quantity).primaryText;
  const reasons = [
    ...reservedBy.map((r) => `${amount(r.quantity)} reserviert für „${r.name}“ (${r.person})`),
    ...bookedOutBy.map(({ event, person, quantity }) => {
      const target = event ? ` für „${event}“` : '';
      return `${amount(quantity)} schon ausgebucht${target}${person ? ` (${person})` : ''}`;
    }),
  ];
  return reasons.length > 0 ? reasons : [`Nur ${amount(item.quantity)} im Keller`];
}

/** Groß- und Kleinschreibung und Leerzeichen am Rand spielen beim Event keine Rolle */
function sameEvent(a: string | undefined, b: string): boolean {
  return (a || '').trim().toLowerCase() === b.trim().toLowerCase();
}

/** Wie viel eine Position wirklich entnimmt: nie mehr, als im Keller ist */
function takenOf(entry: CartEntry, item: InventoryItem): number {
  return Math.min(
    toPrimaryUnitQuantity(item, entry.amount, entry.unit),
    Math.max(0, roundStock(item.quantity)),
  );
}

/**
 * Einzelne Entnahme im Reiter „Buchen“: Reservierte Mengen darf nur entnehmen, wer das Event der
 * Kellerliste angibt. Gibt die Positionen zurück, die für andere Events reserviert sind.
 */
export function findReservationConflicts(
  entries: CartEntry[],
  eventName: string | undefined,
  items: InventoryItem[],
  lists: KellerlisteProject[],
): Shortage[] {
  return entries.flatMap((entry) => {
    const item = items.find((i) => i.id === entry.itemId);
    if (!item) return [];
    const granted = allocate(item, lists);
    const reservedBy = lists
      .filter((p) => !sameEvent(eventName, p.name) && (granted.get(p.id) || 0) > 0)
      .map((p) => ({ name: p.name, person: p.createdBy, quantity: granted.get(p.id)! }));
    const reserved = reservedBy.reduce((sum, r) => sum + r.quantity, 0);
    const available = Math.max(0, roundStock(item.quantity - reserved));
    const needed = takenOf(entry, item);
    if (reserved <= 0 || needed <= available + TOLERANCE) return [];
    return [{ item, needed, available, reservedBy, bookedOutBy: [] }];
  });
}

/**
 * Zieht eine einzelne Entnahme von den Kellerlisten desselben Events ab. Der Rest bleibt reserviert.
 * Ist nichts mehr übrig, gilt die Liste als ausgebucht. Ohne Änderung kommt `lists` selbst zurück.
 */
export function consumeReservations(
  lists: KellerlisteProject[],
  entries: CartEntry[],
  eventName: string | undefined,
  items: InventoryItem[],
  now: string,
): KellerlisteProject[] {
  const open = new Map<string, number>();
  for (const entry of entries) {
    const item = items.find((i) => i.id === entry.itemId);
    if (item) open.set(item.id, takenOf(entry, item));
  }

  let changed = false;
  const next = lists.map((project) => {
    if (project.status !== 'planned' || !sameEvent(eventName, project.name)) return project;
    let touched = false;
    const lines = project.items.flatMap((line) => {
      const item = items.find((i) => i.id === line.itemId);
      const taken = open.get(line.itemId) || 0;
      if (!item || taken <= 0) return [line];
      touched = true;

      const needed = neededOf(line, item);
      const used = Math.min(needed, taken);
      open.set(line.itemId, roundStock(taken - used));
      if (needed - used <= TOLERANCE) return [];

      // Vorne abziehen: Die älteste Reservierung ist die, die gerade entnommen wurde
      let rest = used;
      const reservations = partsOf(project, line, item).flatMap((part) => {
        const cut = Math.min(part.quantity, rest);
        rest = roundStock(rest - cut);
        const quantity = roundStock(part.quantity - cut);
        return quantity > 0 ? [{ at: part.at, quantity }] : [];
      });
      const amount = roundStock((line.amount * (needed - used)) / needed);
      return [{ ...line, amount, reservations }];
    });
    if (!touched) return project;
    changed = true;
    return {
      ...project,
      items: lines,
      updatedAt: now,
      status: lines.length === 0 ? ('booked' as const) : project.status,
    };
  });
  return changed ? next : lists;
}
