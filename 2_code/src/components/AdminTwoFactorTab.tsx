import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ShieldCheck } from 'lucide-react';
import { AppSettings } from '../types';
import {
  disableTwoFactor,
  enableTwoFactor,
  getTwoFactorStatus,
  startTwoFactorSetup,
} from '../utils/twoFactor';
import { Button } from './ui/Button';
import { Field, Notice } from './ui/Field';
import { showMessage } from './ui/dialogs';
import { CodeInput } from './ui/CodeInput';

/** Anmeldung mit Code (2FA) für das eigene Admin-Konto, wie in SiP */
export const AdminTwoFactorTab: React.FC<{ settings: AppSettings }> = ({ settings }) => {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getTwoFactorStatus(settings).then((res) => {
      if (!alive) return;
      if (res.ok) setEnabled(res.value.enabled);
      else setLoadError(res.error);
    });
    return () => {
      alive = false;
    };
  }, [settings]);

  async function begin() {
    setBusy(true);
    const res = await startTwoFactorSetup(settings);
    setBusy(false);
    if (res.ok) {
      setSetup(res.value);
      setCode('');
    } else showMessage(res.error, 'no');
  }

  async function confirm() {
    setBusy(true);
    const res = await enableTwoFactor(settings, code);
    setBusy(false);
    if (!res.ok) return showMessage(res.error, 'no');
    setEnabled(true);
    setSetup(null);
    setCode('');
    showMessage(
      '2FA ist eingeschaltet. Ab jetzt brauchst du beim Anmelden den Code aus der App.',
      'ok',
    );
  }

  async function turnOff() {
    setBusy(true);
    const res = await disableTwoFactor(settings, code);
    setBusy(false);
    if (!res.ok) return showMessage(res.error, 'no');
    setEnabled(false);
    setCode('');
    showMessage('2FA ist ausgeschaltet.', 'ok');
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-line bg-panel p-5">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        <h2 className="text-[19px] font-semibold">Anmeldung mit Code (2FA)</h2>
      </div>
      <p className="text-muted">
        Mit 2FA reicht dein Passwort allein nicht mehr. Beim Anmelden gibst du zusätzlich einen
        6-stelligen Code ein, den eine App auf deinem Handy alle 30 Sekunden neu anzeigt, z. B.
        Google Authenticator, Microsoft Authenticator oder Aegis. Das gilt für dein eigenes
        Admin-Konto.
      </p>

      {loadError && <Notice tone="no">{loadError}</Notice>}
      {enabled === null && !loadError && <p className="text-muted">Wird geladen …</p>}

      {enabled === true && (
        <>
          <Notice tone="ok">2FA ist für dein Konto eingeschaltet.</Notice>
          <p className="text-muted">
            Zum Ausschalten den aktuellen Code aus der App eingeben. Handy verloren? Dann löscht der
            Superuser im PocketBase-Dashboard in „keller_totp“ den Eintrag deines Kontos.
          </p>
          <Field label="Aktueller Code">
            <CodeInput value={code} onChange={setCode} />
          </Field>
          <div>
            <Button variant="no" onClick={turnOff} isLoading={busy} disabled={code.trim() === ''}>
              2FA ausschalten
            </Button>
          </div>
        </>
      )}

      {enabled === false && !setup && (
        <div>
          <Button variant="primary" onClick={begin} isLoading={busy}>
            2FA einrichten
          </Button>
        </div>
      )}

      {enabled === false && setup && (
        <>
          <ol className="flex list-decimal flex-col gap-2 pl-5">
            <li>Öffne die Authenticator-App auf deinem Handy und tippe auf „Hinzufügen“ (+).</li>
            <li>Scanne diesen QR-Code. Geht das nicht, tippe den Schlüssel darunter ein.</li>
            <li>Gib den 6-stelligen Code ein, den die App jetzt zeigt, und bestätige.</li>
          </ol>
          <div className="self-start rounded-lg bg-white p-3">
            <QRCodeSVG value={setup.uri} size={180} />
          </div>
          <p className="break-all font-mono text-[15px]">
            {setup.secret.replace(/(.{4})/g, '$1 ')}
          </p>
          <Field label="Code aus der App">
            <CodeInput value={code} onChange={setCode} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              onClick={confirm}
              isLoading={busy}
              disabled={code.trim() === ''}
            >
              Bestätigen und einschalten
            </Button>
            <Button onClick={() => setSetup(null)}>Abbrechen</Button>
          </div>
        </>
      )}
    </section>
  );
};
