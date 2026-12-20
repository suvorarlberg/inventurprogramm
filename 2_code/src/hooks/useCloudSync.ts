import { Dispatch, SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppSettings, InventoryItem, InventoryTransaction } from '../types';
import {
  getPocketBaseClient,
  pullFromPocketBase,
  pushConfigToPocketBase,
  pushToPocketBase,
  TxPullCursor,
} from '../utils/pocketbaseSync';
import {
  applyPushResult,
  cleanItems,
  cleanTransactions,
  mergeAfterPull,
  sortByNewest,
} from '../logic/inventory';
import { loadTxPullCursor, saveTxPullCursor } from '../state/storage';
import { mergeRemoteConfig } from '../logic/config';

interface CloudSyncInput {
  items: InventoryItem[];
  transactions: InventoryTransaction[];
  settings: AppSettings;
  setItems: Dispatch<SetStateAction<InventoryItem[]>>;
  setTransactions: Dispatch<SetStateAction<InventoryTransaction[]>>;
  setSettings: Dispatch<SetStateAction<AppSettings>>;
}

/** So oft gleicht die App ab, solange sie offen ist und Empfang hat */
const SYNC_INTERVAL_MS = 15000;

/**
 * Abgleich mit dem Server: zuerst offene Buchungen hochladen, dann den aktuellen Stand holen.
 * Läuft beim Start, beim Wiederkehren von Empfang, beim Zurückkehren in die App und alle 15 Sekunden.
 */
export function useCloudSync({
  items,
  transactions,
  settings,
  setItems,
  setTransactions,
  setSettings,
}: CloudSyncInput) {
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [isSyncing, setIsSyncing] = useState(false);
  /** Warum der letzte Abgleich gescheitert ist (null = hat geklappt) */
  const [syncProblem, setSyncProblem] = useState<string | null>(null);
  const running = useRef(false);
  const pullCursor = useRef<TxPullCursor | null>(loadTxPullCursor());

  const hasCloudConfig = Boolean(settings.pocketbaseUrl?.trim());
  const unsyncedCount = useMemo(() => transactions.filter((t) => !t.synced).length, [transactions]);
  const rejectedCount = useMemo(
    () => transactions.filter((t) => !t.synced && t.syncError).length,
    [transactions],
  );

  const syncWithCloud = useCallback(
    async (
      currentItems = items,
      currentTxs = transactions,
      currentSettings = settings,
      /** Alles neu holen statt nur die Änderungen (z. B. beim Tippen auf „Synchronisieren“) */
      fullPull = false,
    ) => {
      if (!navigator.onLine || !currentSettings.pocketbaseUrl?.trim()) return;
      // Ohne gültige Anmeldung liefert der Server keine Daten. Dann nicht abgleichen, sonst wäre die
      // Liste auf dem Gerät plötzlich leer.
      if (!getPocketBaseClient(currentSettings)?.authStore.isValid) return;
      // Zwei Abgleiche gleichzeitig würden sich gegenseitig überschreiben
      if (running.current) return;
      running.current = true;

      setIsSyncing(true);
      try {
        if (currentTxs.some((t) => !t.synced)) {
          const result = await pushToPocketBase(currentSettings, currentItems, currentTxs);
          if (result) {
            setTransactions((prev) => applyPushResult(prev, result.pushed, result.rejected));
          }
        }

        const remote = await pullFromPocketBase(currentSettings, {
          cursor: fullPull ? null : pullCursor.current,
          knownTxs: currentTxs,
        });
        if (!remote) return;

        const remoteItems = cleanItems(remote.items);
        const remoteTxs = cleanTransactions(remote.transactions);
        // Was auf dem Gerät während des Abgleichs passiert ist, bleibt erhalten. Buchungen, die noch
        // nicht oben sind (z. B. vom Server abgelehnt), gehen dabei nie verloren.
        setItems((prev) => mergeAfterPull(currentItems, prev, remoteItems));
        setTransactions((prev) =>
          sortByNewest(mergeAfterPull(currentTxs, prev, remoteTxs, (t) => !t.synced)),
        );
        pullCursor.current = remote.cursor;
        saveTxPullCursor(remote.cursor);

        // Die gemeinsamen Einstellungen schreiben nur Admins (server/pb_hooks/keller_rights.js)
        const isAdmin = getPocketBaseClient(currentSettings)?.authStore.record?.role === 'admin';
        if (remote.config?.categories?.length) {
          const merged = mergeRemoteConfig(currentSettings, remote.config, remoteItems);
          setSettings(merged.settings);
          if (merged.needsPush && isAdmin) {
            await pushConfigToPocketBase(merged.settings, remote.config.deletedCategoryIds || []);
          }
        } else if (isAdmin) {
          // Auf dem Server gibt es noch keine gemeinsamen Einstellungen
          await pushConfigToPocketBase(currentSettings);
        }
        setSyncProblem(null);
      } catch (err) {
        // Alles bleibt auf dem Gerät, der nächste Abgleich holt es nach. Den Grund zeigt die Kopfzeile.
        setSyncProblem(describeSyncError(err));
      } finally {
        running.current = false;
        setIsSyncing(false);
      }
    },
    [items, transactions, settings, setItems, setTransactions, setSettings],
  );

  // Empfang, Rückkehr in die App und regelmäßiger Abgleich
  useEffect(() => {
    const syncIfVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void syncWithCloud();
    };
    const handleOnline = () => {
      setIsOnline(true);
      void syncWithCloud();
    };
    const handleOffline = () => setIsOnline(false);

    const intervalId = window.setInterval(syncIfVisible, SYNC_INTERVAL_MS);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', syncIfVisible);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', syncIfVisible);
    };
  }, [syncWithCloud]);

  // Erster Abgleich beim Start
  useEffect(() => {
    if (hasCloudConfig && navigator.onLine) void syncWithCloud();
    // Nur wenn sich die Server-Adresse ändert
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasCloudConfig]);

  return {
    isOnline,
    isSyncing,
    hasCloudConfig,
    unsyncedCount,
    rejectedCount,
    syncProblem,
    syncWithCloud,
  };
}

/** Kurzer Grund für die Kopfzeile, warum der Abgleich nicht geklappt hat */
export function describeSyncError(err: unknown): string {
  const status = (err as { status?: unknown })?.status;
  if (typeof status !== 'number' || status === 0) return 'Server nicht erreichbar';
  if (status === 401) return 'Anmeldung abgelaufen, bitte neu anmelden';
  if (status === 403) return 'Keine Berechtigung';
  if (status === 429) return 'Zu viele Anfragen, gleich noch einmal';
  if (status >= 500) return `Server-Fehler (${status})`;
  return `Abgleich fehlgeschlagen (Fehler ${status})`;
}
