import { useSyncExternalStore } from 'react';
import { ItemEdits, withoutEdits } from '../logic/itemEdits';
import { saveToStorage, STORAGE_KEYS } from './storage';

/** Noch nicht hochgeladene Änderungen an Artikeln. Liegen auf dem Gerät und überstehen einen Neustart. */
function load(): ItemEdits {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.ITEM_EDITS) || 'null');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

/** Erst beim ersten Zugriff gelesen: Die Apple-App holt vorher eine Zweitkopie zurück (main.tsx) */
let current: ItemEdits | undefined;
const listeners = new Set<() => void>();

export const getItemEdits = (): ItemEdits => (current ??= load());

export function setItemEdits(next: ItemEdits) {
  if (next === getItemEdits()) return;
  current = next;
  saveToStorage(STORAGE_KEYS.ITEM_EDITS, next);
  listeners.forEach((listener) => listener());
}

export function clearItemEdits(done: ItemEdits) {
  if (Object.keys(done).length > 0) setItemEdits(withoutEdits(getItemEdits(), done));
}

export function useItemEditCount(): number {
  const edits = useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, getItemEdits);
  return Object.keys(edits).length;
}
