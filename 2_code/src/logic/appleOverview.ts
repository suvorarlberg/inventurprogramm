import type { InventoryItem, InventoryTransaction } from '../types';
import { formatExpiryDate, formatStockDisplay, parseDateOnly } from '../utils/units';
import { openBorrowedByItem, openQuantityOfLine } from './inventory';
import { computeShoppingLines, drinkGroupLiters, formatLiters } from './stock';

/**
 * Was die Apple-App außerhalb der eigentlichen App zeigt: das Widget am Startbildschirm und die
 * Erinnerungen. Beides rechnet der gemeinsame Code aus, Swift zeigt es nur an.
 */

export interface OverviewLine {
  name: string;
  amount: string;
}

/** Gegenstück in Swift: ios/App/KellerWidget/Overview.swift. Personennamen gehören nicht hinein. */
export interface WidgetOverview {
  updatedAt: string;
  lowCount: number;
  low: OverviewLine[];
  loanCount: number;
  loans: OverviewLine[];
}

export interface Reminder {
  id: string;
  title: string;
  body: string;
  /** Zeitpunkt als ISO-Text */
  at: string;
}

/** Mehr passt auch ins große Widget nicht */
const MAX_WIDGET_LINES = 8;
/** iOS merkt sich höchstens 64 geplante Mitteilungen pro App */
const MAX_REMINDERS = 50;
/** So viele Tage vor dem MHD */
const EXPIRY_DAYS_BEFORE = [14, 1];
/** So viele Tage nach der Entnahme eines Leihgeräts */
const LOAN_DAYS_AFTER = [3, 7, 14, 28];

export function buildOverview(
  items: InventoryItem[],
  transactions: InventoryTransaction[],
  now: Date,
): WidgetOverview {
  const borrowed = openBorrowedByItem(transactions, items);
  const low = new Map<string, OverviewLine>();
  for (const { item, missingLiters } of computeShoppingLines(items, borrowed)) {
    // Alle Flaschengrößen eines Getränks sind eine Zeile
    if (missingLiters !== undefined && item.drinkGroupId) {
      low.set(item.drinkGroupId, {
        name: item.drinkGroupName || item.name,
        amount: formatLiters(drinkGroupLiters(items, item.drinkGroupId)),
      });
    } else {
      low.set(item.id, { name: item.name, amount: formatStockDisplay(item).primaryText });
    }
  }
  const loans = items
    .filter((item) => item.isReturnable && borrowed[item.id] > 0)
    .map((item) => ({
      name: item.name,
      amount: formatStockDisplay(item, borrowed[item.id]).primaryText,
    }));

  return {
    updatedAt: now.toISOString(),
    lowCount: low.size,
    low: [...low.values()].slice(0, MAX_WIDGET_LINES),
    loanCount: loans.length,
    loans: loans.slice(0, MAX_WIDGET_LINES),
  };
}

/** Erinnerungen an bald ablaufende Artikel und an Leihgeräte, die man selbst entnommen hat */
export function buildReminders(
  items: InventoryItem[],
  transactions: InventoryTransaction[],
  account: { id: string; name: string },
  now: Date,
): Reminder[] {
  return [...expiryReminders(items), ...loanReminders(items, transactions, account)]
    .filter((reminder) => reminder.at > now.toISOString())
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(0, MAX_REMINDERS);
}

function expiryReminders(items: InventoryItem[]): Reminder[] {
  // Was am selben Tag abläuft, kommt in eine gemeinsame Mitteilung
  const byDate = new Map<string, string[]>();
  for (const item of items) {
    const hasStock = item.quantity > 0 || (item.openPackLevel && item.openPackLevel !== 'empty');
    if (!hasStock || !parseDateOnly(item.expiryDate)) continue;
    const date = formatExpiryDate(item.expiryDate);
    byDate.set(date, [...(byDate.get(date) ?? []), item.name]);
  }
  return [...byDate].flatMap(([date, names]) =>
    EXPIRY_DAYS_BEFORE.map((days) => ({
      id: `mhd-${date}-${days}`,
      title: days === 1 ? 'Läuft morgen ab' : `Läuft in ${days} Tagen ab`,
      body: `${shortList(names)} (MHD ${date})`,
      at: atHour(parseDateOnly(date)!, -days, 10),
    })),
  );
}

function loanReminders(
  items: InventoryItem[],
  transactions: InventoryTransaction[],
  account: { id: string; name: string },
): Reminder[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return transactions.flatMap((tx) => {
    // Vor dem ersten Abgleich kennt eine Buchung ihr Konto noch nicht
    const isOwn = tx.createdBy ? tx.createdBy === account.id : tx.personName === account.name;
    if (tx.type !== 'withdraw' || !isOwn) return [];
    const names = tx.items
      .filter((line) => {
        const item = byId.get(line.itemId);
        return item?.isReturnable && openQuantityOfLine(tx, line, item) > 0.0001;
      })
      .map((line) => line.itemName);
    if (names.length === 0) return [];
    return LOAN_DAYS_AFTER.map((days) => ({
      id: `leihe-${tx.id}-${days}`,
      title: 'Noch nicht zurückgebucht',
      body: shortList(names) + (tx.eventName ? ` (${tx.eventName})` : ''),
      at: atHour(new Date(tx.timestamp), days, 18),
    }));
  });
}

/** „Cola, Käse, Toast und 2 weitere“ */
function shortList(names: string[]): string {
  if (names.length <= 4) return names.join(', ');
  return `${names.slice(0, 3).join(', ')} und ${names.length - 3} weitere`;
}

function atHour(day: Date, addDays: number, hour: number): string {
  const date = new Date(day);
  date.setDate(date.getDate() + addDays);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}
