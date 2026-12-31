import React, { useState } from 'react';
import { Button } from './ui/Button';
import { Field, fieldClass, Notice } from './ui/Field';
import { Modal } from './ui/Modal';
import { Copyright } from './ui/Copyright';
import { PrivacyLink } from './ui/PrivacyLink';
import logo from '../assets/logo.svg';
import { loginServerAdmin } from '../utils/maintenance';

interface MaintenanceViewProps {
  onBypass: () => void;
  estimatedTime?: string;
}

/** Wartungsseite wie in SiP. Admins können sie mit ihrem Konto umgehen. */
export const MaintenanceView: React.FC<MaintenanceViewProps> = ({
  onBypass,
  estimatedTime = '',
}) => {
  const [showAdminBypass, setShowAdminBypass] = useState(false);
  const [bypassKey, setBypassKey] = useState('');
  const [bypassUser, setBypassUser] = useState('');
  const [bypassError, setBypassError] = useState<string | null>(null);
  const [bypassCode, setBypassCode] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      window.location.reload();
    }, 600);
  };

  const handleBypassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isChecking) return;
    setIsChecking(true);
    setBypassError(null);
    const result = await loginServerAdmin(
      bypassUser,
      bypassKey,
      needsCode ? bypassCode : undefined,
    );
    setIsChecking(false);
    setBypassCode('');
    if (result.client) {
      result.client.authStore.clear();
      onBypass();
    } else {
      setNeedsCode(Boolean(result.needsCode));
      setBypassError(result.errorReason ?? null);
    }
  };

  function closeBypass() {
    setShowAdminBypass(false);
    setBypassError(null);
    setBypassKey('');
    setNeedsCode(false);
  }

  return (
    <div className="flex min-h-screen flex-col bg-page text-fg">
      <header className="flex items-center gap-2.5 border-b border-line bg-panel px-4 py-3 sm:px-5">
        <img src={logo} alt="" className="h-9 w-9 object-contain" />
        <span className="text-[17px] font-semibold">Inventurprogramm</span>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-10 text-center">
        <p className="text-balance text-muted">
          <span
            aria-hidden="true"
            className="mr-2 inline-block h-2.5 w-2.5 rounded-full border border-control bg-accent-500"
          />
          Geplante Wartungs- und Optimierungsarbeiten
        </p>
        <h1 className="text-[32px] leading-tight font-bold text-balance">
          Das Inventurprogramm wird umgebaut.
        </h1>
        {estimatedTime.trim() && (
          <p className="text-[17px] text-balance wrap-anywhere">
            Voraussichtliche Wiederverfügbarkeit: {estimatedTime}
          </p>
        )}
        <Button isLoading={isRefreshing} onClick={handleManualRefresh}>
          Noch einmal laden
        </Button>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[15px] text-muted sm:px-5">
        <Copyright />
        <PrivacyLink />
        <Button variant="quiet" onClick={() => setShowAdminBypass(true)}>
          Admin-Zugang
        </Button>
      </footer>

      {showAdminBypass && (
        <Modal title="Wartung umgehen" maxWidth="md" onClose={closeBypass}>
          <form onSubmit={handleBypassSubmit} className="flex flex-col gap-4">
            <p className="text-muted">Dafür brauchst du ein Admin-Konto.</p>
            <Field label="Benutzername">
              <input
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                placeholder="admin@schuelerunion.at"
                value={bypassUser}
                onChange={(e) => setBypassUser(e.target.value)}
                className={fieldClass}
              />
            </Field>
            <Field label="Passwort">
              <input
                type="password"
                autoComplete="current-password"
                autoFocus
                value={bypassKey}
                onChange={(e) => {
                  setBypassKey(e.target.value);
                  setBypassError(null);
                }}
                className={fieldClass}
              />
            </Field>
            {needsCode && (
              <Field label="Code aus der App oder Notfallcode">
                <input
                  type="text"
                  autoComplete="one-time-code"
                  autoFocus
                  value={bypassCode}
                  onChange={(e) => setBypassCode(e.target.value)}
                  className={fieldClass}
                />
              </Field>
            )}
            {bypassError && <Notice tone="no">{bypassError}</Notice>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={closeBypass}>Abbrechen</Button>
              <Button type="submit" variant="primary" isLoading={isChecking}>
                Anmelden
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default MaintenanceView;
