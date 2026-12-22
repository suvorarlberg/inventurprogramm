import { AppSettings, CategoryInfo, InventoryItem, KellerlisteProject } from '../types';
import { CATEGORIES, DEFAULT_ALLOWED_MEMBERS, DEFAULT_SETTINGS } from '../data/defaultData';
import type { CloudConfigPayload } from '../utils/pocketbaseSync';
import { LEGACY_SECRET_FIELDS } from '../state/storage';
import { sameLabel, upgradeCategories } from './categories';

/** Mitgelieferte Kategorien. Fehlt eine auf dem Server, hat sie ein Admin gelöscht. */
const DEFAULT_CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));

export interface MergedConfig {
  settings: AppSettings;
  /** Die zusammengeführten Einstellungen müssen zurück auf den Server */
  needsPush: boolean;
}

/**
 * Führt die gemeinsamen Einstellungen vom Server mit denen auf dem Gerät zusammen.
 * Grundsätzlich gilt der Server. Nur eigene Kategorien, die es bisher nur auf dem Gerät oder in
 * Artikeln gibt, kommen dazu und werden dann hochgeladen.
 */
export function mergeRemoteConfig(
  current: AppSettings,
  remote: CloudConfigPayload,
  remoteItems: InventoryItem[],
): MergedConfig {
  const deleted = new Set([
    ...(remote.deletedCategoryIds || []),
    ...(current.deletedCategoryIds || []),
  ]);
  const categories: CategoryInfo[] = [...remote.categories];
  let addedCategories = false;

  for (const local of current.categories || DEFAULT_SETTINGS.categories) {
    if (
      !DEFAULT_CATEGORY_IDS.has(local.id) &&
      !deleted.has(local.id) &&
      !categories.some((c) => c.id === local.id || sameLabel(c.label, local.label))
    ) {
      categories.push(local);
      addedCategories = true;
    }
  }

  for (const item of remoteItems) {
    if (item.category && !categories.some((c) => c.id === item.category)) {
      const label = item.categoryLabel || item.category;
      categories.push({
        id: item.category,
        label,
        shortLabel: label.length > 18 ? label.slice(0, 16) + '…' : label,
        description: 'Eigene Vereins-Kategorie',
        color: 'violet',
        defaultReturnable: item.isReturnable,
      });
      addedCategories = true;
    }
  }

  // Kellerlisten: Gibt es sie auf dem Server, gelten sie. Sonst die neueren vom Gerät.
  let projectLists: KellerlisteProject[];
  if (remote.projectLists !== undefined) {
    projectLists = Array.isArray(remote.projectLists) ? remote.projectLists : [];
  } else {
    projectLists = Array.isArray(current.projectLists) ? current.projectLists : [];
  }

  // Ältere Versionen haben Passwörter in die Konfiguration geschrieben. Die werden entfernt.
  const remoteHasSecrets = LEGACY_SECRET_FIELDS.some((field) => field in remote);

  const upgraded = upgradeCategories(categories);

  return {
    settings: {
      ...current,
      clubName: remote.clubName || current.clubName,
      memberPermissions: remote.memberPermissions ?? current.memberPermissions,
      adminCanDownloadApp: remote.adminCanDownloadApp ?? current.adminCanDownloadApp,
      memberOverrides: remote.memberOverrides ?? current.memberOverrides,
      allowedMembers: remote.allowedMembers?.length
        ? remote.allowedMembers
        : current.allowedMembers || DEFAULT_ALLOWED_MEMBERS,
      projectLists,
      commonEvents: remote.commonEvents?.length ? remote.commonEvents : current.commonEvents,
      categories: upgraded.categories,
      deletedCategoryIds: [...deleted].filter((id) => !categories.some((c) => c.id === id)),
    },
    needsPush: addedCategories || remoteHasSecrets || upgraded.changed,
  };
}
