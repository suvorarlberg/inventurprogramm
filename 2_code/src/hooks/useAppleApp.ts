import { useEffect, useRef } from 'react';
import type { InventoryItem, InventoryTransaction, MemberAccount } from '../types';
import { buildOverview, buildReminders } from '../logic/appleOverview';
import { isAppleApp, onAppleOpen, OpenTarget, updateAppleOverview } from '../utils/apple';

/** Hält in der Apple-App Widget und Erinnerungen aktuell und öffnet, was dort angetippt wurde */
export function useAppleApp(
  items: InventoryItem[],
  transactions: InventoryTransaction[],
  account: MemberAccount | null,
  onOpen: (target: OpenTarget) => void,
): void {
  const id = account?.id;
  const name = account?.name;

  useEffect(() => {
    if (!isAppleApp()) return;
    if (!id || !name) {
      updateAppleOverview(null);
      return;
    }
    const now = new Date();
    updateAppleOverview({
      overview: buildOverview(items, transactions, now),
      reminders: buildReminders(items, transactions, { id, name }, now),
    });
  }, [items, transactions, id, name]);

  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  // Erst nach dem Anmelden zuhören, bis dahin hebt Swift den Wunsch auf
  useEffect(() => (id ? onAppleOpen((target) => onOpenRef.current(target)) : undefined), [id]);
}
