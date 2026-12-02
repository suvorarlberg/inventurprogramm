import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Lock,
  Smartphone,
  KeyRound,
  Eye,
  EyeOff,
  AlertCircle,
  X,
  CheckCircle2,
  ArrowLeft,
} from 'lucide-react';
import { verifyTotpCode, verifyAndConsumeBackupCode } from '../utils/totp';

interface AdminUnlockModalProps {
  isOpen: boolean;
  onClose: () => void;
  adminPassword: string;
  totpEnabled?: boolean;
  totpSecret?: string;
  totpBackupCodes?: string[];
  onConsumeBackupCode: (usedCode: string) => Promise<boolean>;
  onUnlockSuccess: () => void;
}

export const AdminUnlockModal: React.FC<AdminUnlockModalProps> = ({
  isOpen,
  onClose,
  adminPassword,
  totpEnabled,
  totpSecret,
  totpBackupCodes = [],
  onConsumeBackupCode,
  onUnlockSuccess,
}) => {
  const [stage, setStage] = useState<'password' | 'totp' | 'backup_code'>('password');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCodeInput, setTotpCodeInput] = useState('');
  const [backupCodeInput, setBackupCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStage('password');
      setPasswordInput('');
      setTotpCodeInput('');
      setBackupCodeInput('');
      setErrorMsg(null);
      setSuccessNotice(null);
      setShowPassword(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const entered = passwordInput.trim();
    if (!entered) {
      setErrorMsg('Bitte gib das Administrator-Passwort ein.');
      return;
    }

    if (entered !== adminPassword) {
      setErrorMsg('Ungültiges Administrator-Passwort, bitte versuche es erneut!');
      return;
    }

    // Passwort korrekt -> Wenn 2FA aktiv ist, zur 2FA-Ebene wechseln
    if (totpEnabled && totpSecret) {
      setStage('totp');
      setTotpCodeInput('');
      setErrorMsg(null);
      return;
    }

    // Wenn kein 2FA aktiv ist, direkt entsperren
    onUnlockSuccess();
    onClose();
  }

  async function handleTotpSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!totpSecret) {
      setErrorMsg('2FA-Geheimschlüssel nicht gefunden. Bitte Notfallcode nutzen.');
      return;
    }

    const clean = totpCodeInput.replace(/\s+/g, '').trim();
    if (clean.length !== 6) {
      setErrorMsg('Bitte gib den vollständigen 6-stelligen Code ein.');
      return;
    }

    setIsVerifying(true);
    try {
      const valid = await verifyTotpCode(totpSecret, clean);
      if (!valid) {
        setErrorMsg('Ungültiger 6-stelliger Code. Bitte überprüfe die Authenticator-App und versuche es erneut.');
        return;
      }

      onUnlockSuccess();
      onClose();
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleBackupCodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const cleanInput = backupCodeInput.trim();
    if (!cleanInput) {
      setErrorMsg('Bitte gib einen Notfallcode ein.');
      return;
    }

    const verification = verifyAndConsumeBackupCode(cleanInput, totpBackupCodes);
    if (!verification.valid || !verification.usedCode) {
      setErrorMsg('Ungültiger oder bereits verbrauchter Notfallcode. Bitte überprüfe deine Liste.');
      return;
    }

    setIsVerifying(true);
    try {
      const consumed = await onConsumeBackupCode(verification.usedCode);
      if (!consumed) {
        setErrorMsg('Fehler beim Einlösen des Notfallcodes. Bitte erneut versuchen.');
        return;
      }

      setSuccessNotice(`Notfallcode erfolgreich eingelöst! Noch ${verification.remainingCodes.length} Ersatzcodes übrig.`);
      setTimeout(() => {
        onUnlockSuccess();
        onClose();
      }, 700);
    } finally {
      setIsVerifying(false);
    }
  }

  const remainingBackupCount = totpBackupCodes.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-page backdrop-blur-md animate-in fade-in">
      <div className="relative w-full max-w-md bg-panel border border-line rounded-lg p-6 sm:p-7 text-fg">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-line">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-warn/20 text-warn border border-warn">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-fg">Admin-Bereich entsperren</h3>
              <p className="text-xs text-muted">
                {stage === 'password' && 'Identitätsprüfung per Administrator-Passwort'}
                {stage === 'totp' && 'Zwei-Faktor-Authentifizierung (2FA)'}
                {stage === 'backup_code' && 'Ausfallschutz mit Einmal-Notfallcode'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted hover:text-fg hover:bg-raised transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Meldungen */}
        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-no/20 border border-no text-no text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-no shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successNotice && (
          <div className="mb-4 p-3 rounded-lg bg-accent-500/20 border border-ok text-ok text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-ok shrink-0 mt-0.5" />
            <span>{successNotice}</span>
          </div>
        )}

        {/* STUFE 1: Passwort-Abfrage */}
        {stage === 'password' && (
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-fg mb-1.5">
                Admin-Passwort
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-muted">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoFocus
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Passwort eingeben..."
                  className="w-full pl-9 pr-10 py-2.5 rounded-lg bg-page border border-control text-fg text-sm focus:outline-none focus:border-fg"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-muted hover:text-fg cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-xs sm:text-sm transition cursor-pointer"
            >
              {totpEnabled && totpSecret ? 'Weiter zur 2FA-Bestätigung' : 'Admin-Bereich entsperren'}
            </button>
          </form>
        )}

        {/* STUFE 2: TOTP 6-Ziffern-Code */}
        {stage === 'totp' && (
          <form onSubmit={handleTotpSubmit} className="space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-fg font-bold text-sm">
                <Smartphone className="w-4 h-4" />
                <span>6-stelligen Authenticator-Code eingeben</span>
              </div>
              <p className="text-xs text-muted leading-relaxed">
                Öffne deine Authenticator-App (z. B. Google Authenticator, Apple Passwörter) und gib den aktuellen Code ein:
              </p>
            </div>

            <div>
              <input
                type="text"
                required
                autoFocus
                maxLength={6}
                value={totpCodeInput}
                onChange={(e) => setTotpCodeInput(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="w-full py-3 px-4 rounded-lg bg-page border border-control text-fg font-mono text-center tracking-[0.5em] text-2xl font-bold focus:outline-none focus:border-fg focus:ring-1 focus:ring-fg"
              />
            </div>

            <button
              type="submit"
              disabled={isVerifying || totpCodeInput.length !== 6}
              className="w-full py-2.5 px-4 rounded-lg bg-accent-500 hover:bg-accent-400 disabled:opacity-50 text-on-accent font-bold text-xs sm:text-sm transition cursor-pointer"
            >
              {isVerifying ? 'Überprüfe Code...' : 'Code bestätigen & Admin entsperren'}
            </button>

            <div className="pt-2 flex flex-col items-center gap-2 border-t border-line text-xs">
              <button
                type="button"
                onClick={() => {
                  setStage('backup_code');
                  setErrorMsg(null);
                }}
                className="text-warn hover:underline cursor-pointer"
              >
                Kein Zugriff auf das Smartphone? Ersatzcode verwenden
              </button>
              <button
                type="button"
                onClick={() => {
                  setStage('password');
                  setErrorMsg(null);
                }}
                className="text-muted hover:text-fg flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Zurück zum Passwort</span>
              </button>
            </div>
          </form>
        )}

        {/* NOTFALLSTUFE: Ersatzcode */}
        {stage === 'backup_code' && (
          <form onSubmit={handleBackupCodeSubmit} className="space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-warn font-bold text-sm">
                <KeyRound className="w-4 h-4" />
                <span>Ersatzcode (Notfallzugang)</span>
              </div>
              <p className="text-xs text-fg leading-relaxed">
                Gib einen deiner 10 Notfallcodes ein. Jeder Code kann genau einmal zur Anmeldung genutzt werden.
              </p>
              <div className="text-[11px] text-muted font-mono pt-0.5">
                Verbleibende Ersatzcodes: <strong className="text-fg">{remainingBackupCount}</strong> von 10
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-fg mb-1">
                Notfallcode eingeben (z. B. XXXX-XXXX)
              </label>
              <input
                type="text"
                required
                autoFocus
                value={backupCodeInput}
                onChange={(e) => setBackupCodeInput(e.target.value.toUpperCase())}
                placeholder="XXXX-XXXX"
                className="w-full py-2.5 px-3.5 rounded-lg bg-page border border-control text-fg font-mono text-center tracking-widest text-base font-bold focus:outline-none focus:border-fg uppercase"
              />
            </div>

            <button
              type="submit"
              disabled={isVerifying || !backupCodeInput.trim()}
              className="w-full py-2.5 px-4 rounded-lg bg-accent-500 hover:bg-accent-400 disabled:opacity-50 text-on-accent font-bold text-xs sm:text-sm transition cursor-pointer"
            >
              {isVerifying ? 'Prüfe Notfallcode...' : 'Mit Notfallcode entsperren'}
            </button>

            <div className="pt-2 text-center border-t border-line">
              <button
                type="button"
                onClick={() => {
                  setStage('password');
                  setErrorMsg(null);
                }}
                className="text-xs text-muted hover:text-fg flex items-center justify-center gap-1 mx-auto cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Zurück zur regulären Anmeldung</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
