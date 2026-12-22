import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { AppUpdate, describeUpdateError, isUpdateAvailable } from '../utils/appUpdate';
import { APP_VERSION } from './ui/Copyright';
import { Button } from './ui/Button';
import { showMessage } from './ui/dialogs';

interface AppUpdateNoticeProps {
  isOnline: boolean;
  unsyncedCount: number;
  onSync: () => Promise<void>;
}

/** Hinweis in der Android-App, dass es eine neue Version gibt. „Später“ gilt bis zum nächsten Start. */
export const AppUpdateNotice: React.FC<AppUpdateNoticeProps> = ({
  isOnline,
  unsyncedCount,
  onSync,
}) => {
  const [available, setAvailable] = useState(false);
  /** Fortschritt in Prozent, null = es läuft kein Download */
  const [percent, setPercent] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    void isUpdateAvailable(APP_VERSION).then((result) => {
      if (active) setAvailable(result);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!available || !isOnline) return null;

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
          <p className="font-semibold">Neue Version {APP_VERSION} verfügbar</p>
          <p className="text-[13px] text-muted">Deine Buchungen bleiben beim Update erhalten.</p>
        </div>
        <div className="flex gap-2">
          {percent === null && (
            <Button variant="quiet" onClick={() => setAvailable(false)}>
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
