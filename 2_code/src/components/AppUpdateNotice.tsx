import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { AppUpdate, describeUpdateError, findUpdate } from '../utils/appUpdate';
import { APP_VERSION } from './ui/Copyright';
import { Button } from './ui/Button';
import { showMessage } from './ui/dialogs';

interface AppUpdateNoticeProps {
  isOnline: boolean;
  unsyncedCount: number;
  onSync: () => Promise<void>;
}

/** So oft sucht die offene App nach einer neuen Version */
const CHECK_INTERVAL_MS = 30 * 60 * 1000;
/** Beim Zurückkehren in die App frühestens so lange nach der letzten Suche wieder */
const MIN_PAUSE_MS = 5 * 60 * 1000;

/**
 * Hinweis in der Android-App, dass es eine neue Version gibt. Gesucht wird beim Start, beim
 * Zurückkehren in die App und regelmäßig, solange sie offen ist. „Später“ gilt für diese Version bis
 * zum nächsten Start.
 */
export const AppUpdateNotice: React.FC<AppUpdateNoticeProps> = ({
  isOnline,
  unsyncedCount,
  onSync,
}) => {
  /** Neue Version, null = keine */
  const [available, setAvailable] = useState<string | null>(null);
  const [postponed, setPostponed] = useState<string | null>(null);
  /** Fortschritt in Prozent, null = es läuft kein Download */
  const [percent, setPercent] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    let lastCheck = 0;
    const check = () => {
      lastCheck = Date.now();
      void findUpdate(APP_VERSION).then((version) => {
        if (active) setAvailable(version);
      });
    };
    const checkIfDue = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      if (Date.now() - lastCheck >= MIN_PAUSE_MS) check();
    };

    check();
    const intervalId = window.setInterval(checkIfDue, CHECK_INTERVAL_MS);
    document.addEventListener('visibilitychange', checkIfDue);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', checkIfDue);
    };
  }, []);

  if (!available || available === postponed || !isOnline) return null;

  async function handleUpdate() {
    setPercent(0);
    const listener = await AppUpdate.addListener('downloadProgress', (p) => setPercent(p.percent));
    try {
      // Das Update löscht nichts, aber was schon am Server ist, ist auf jeden Fall sicher
      if (unsyncedCount > 0) await onSync();
      await AppUpdate.downloadAndInstall();
    } catch (err) {
      showMessage(describeUpdateError(err), 'no');
    } finally {
      void listener.remove();
      setPercent(null);
    }
  }

  return (
    <section
      aria-label="App-Update"
      className="border-b border-line bg-panel px-4 py-3 sm:px-6 no-print"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="font-semibold">Neue Version {available} verfügbar</p>
          <p className="text-[13px] text-muted">Deine Buchungen bleiben beim Update erhalten.</p>
        </div>
        <div className="flex gap-2">
          {percent === null && (
            <Button variant="quiet" onClick={() => setPostponed(available)}>
              Später
            </Button>
          )}
          <Button
            variant="primary"
            isLoading={percent !== null}
            leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
            onClick={() => void handleUpdate()}
          >
            {percent === null ? 'Aktualisieren' : `Wird geladen … ${percent} %`}
          </Button>
        </div>
      </div>
    </section>
  );
};
