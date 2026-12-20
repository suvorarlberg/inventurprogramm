import { MemberPermissions } from '../types';
import type { ActiveTab } from '../components/Header';

/** Welche Bereiche ein Konto sehen darf, in der Reihenfolge der Leiste */
export function allowedTabs(permissions: MemberPermissions, isAdmin: boolean): ActiveTab[] {
  const tabs: ActiveTab[] = [];
  if (permissions.canViewInventory || permissions.canBook || permissions.canRestock) {
    tabs.push('booking');
  }
  if (isAdmin || permissions.canDoInitialInventory) tabs.push('inventory');
  if (permissions.canViewKellerlisten) tabs.push('kellerliste');
  if (permissions.canViewHistory) tabs.push('history');
  if (permissions.canViewShoppingList || permissions.canRestock) tabs.push('shopping');
  if (isAdmin) tabs.push('admin');
  return tabs;
}
