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

let current: ItemEdits = load();
const listeners = new Set<() => void>();

export const getItemEdits = () => current;

export function setItemEdits(next: ItemEdits) {
  if (next === current) return;
  current = next;
  saveToStorage(STORAGE_KEYS.ITEM_EDITS, next);
  listeners.forEach((listener) => listener());
}

export function clearItemEdits(done: ItemEdits) {
  if (Object.keys(done).length > 0) setItemEdits(withoutEdits(current, done));
}

export function useItemEditCount(): number {
  const edits = useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, getItemEdits);
  return Object.keys(edits).length;
}
