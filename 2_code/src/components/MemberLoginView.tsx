import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Eye, EyeOff, Smartphone } from 'lucide-react';
import logo from '../assets/logo.svg';
import { AppSettings, MemberAccount } from '../types';
import { isMailEnabled, requestPasswordLink } from '../utils/accountMail';
import {
  LOGIN_ADDRESS_ERROR,
  LOGIN_EXAMPLE,
  OWN_PASSWORD_MIN_LENGTH,
  signIn,
  toLoginEmail,
} from '../utils/auth';
import { Copyright } from './ui/Copyright';
import { PrivacyLink } from './ui/PrivacyLink';
import { APK_DOWNLOAD_URL, APK_FILE_NAME } from '../utils/pocketbaseSync';
import { Button } from './ui/Button';
import { Field, fieldClass, Notice } from './ui/Field';
import { PasswordChangeForm } from './PasswordChangeForm';
import { CodeInput } from './ui/CodeInput';

interface MemberLoginViewProps {
  clubName: string;
  settings: AppSettings;
  /** Nach dem Festlegen des Passworts über einen Link: Adresse schon eingetragen */
  initialUsername?: string;
  onLoginSuccess: (account: MemberAccount) => void;
}

/** Anmeldung wie in SiP: Konto aus PocketBase, beim ersten Mal ein eigenes Passwort festlegen. */
export const MemberLoginView: React.FC<MemberLoginViewProps> = ({
  settings,
  initialUsername,
  onLoginSuccess,
}) => {
  const [stage, setStage] = useState<'credentials' | 'change_password' | 'forgot'>('credentials');
  const [usernameInput, setUsernameInput] = useState(initialUsername ?? '');
  const [okMsg, setOkMsg] = useState<string | null>(
    initialUsername === undefined ? null : 'Dein Passwort ist gespeichert. Melde dich jetzt an.',
  );
  const [canSendMail, setCanSendMail] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsCode, setNeedsCode] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  // In der Android-App bleibt man immer angemeldet, im Browser entscheidet der Haken
  const isAndroidApp = Capacitor.isNativePlatform();
  const [remember, setRemember] = useState(true);

  useEffect(() => {
    let active = true;
    void isMailEnabled(settings).then((enabled) => {
      if (active) setCanSendMail(enabled);
    });
    return () => {
      active = false;
    };
  }, [settings]);

  async function submitForgot() {
    if (isVerifying) return;
    const email = toLoginEmail(usernameInput);
    setErrorMsg(email ? null : LOGIN_ADDRESS_ERROR);
    if (!email) return;
    setIsVerifying(true);
    const problem = await requestPasswordLink(settings, email);
    setIsVerifying(false);
    if (problem) {
      setErrorMsg(problem);
      return;
    }
    setStage('credentials');
    setOkMsg(
      `Wenn es ein Konto mit ${email} gibt, bekommst du gleich eine E-Mail mit einem Link. Er gilt 30 Minuten. Kommt nichts an, schau im Spam-Ordner nach oder wende dich an die Admins.`,
    );
  }

  async function submitLogin(password: string) {
    if (isVerifying) return;
    setErrorMsg(null);
    setOkMsg(null);
    if (!usernameInput.trim() || !password) {
      setErrorMsg('Bitte gib deinen Benutzernamen und dein Passwort ein.');
      return;
    }
    setIsVerifying(true);
    try {
      const result = await signIn(
        settings,
        usernameInput,
        password,
        needsCode ? codeInput : undefined,
        isAndroidApp || remember,
      );
      if (result.account) {
        onLoginSuccess(result.account);
        return;
      }
      if (result.mustChangePassword) {
        setStage('change_password');
        return;
      }
      setStage('credentials');
      if (result.needsCode) {
        setNeedsCode(true);
        setCodeInput('');
      }
      setErrorMsg(result.errorReason ?? null);
    } finally {
      setIsVerifying(false);
    }
  }

  function backToCredentials() {
    setPasswordInput('');
    setErrorMsg(null);
    setStage('credentials');
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-4 text-fg">
      <main className="flex w-full max-w-md flex-col gap-5 rounded-lg border border-line bg-panel p-5 sm:p-7">
        <div className="flex items-center gap-3">
          <img src={logo} alt="" className="h-12 w-12 shrink-0 object-contain" />
          <div>
            <h1 className="text-[21px] leading-tight font-bold">Inventurprogramm</h1>
            <p className="text-[15px] text-muted">Anmeldung</p>
          </div>
        </div>

        {errorMsg && <Notice tone="no">{errorMsg}</Notice>}
        {okMsg && stage === 'credentials' && <Notice tone="ok">{okMsg}</Notice>}

        {stage === 'credentials' && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submitLogin(passwordInput);
            }}
          >
            <Field label="Benutzername">
              <input
                type="text"
                required
                autoComplete="username"
                inputMode="email"
                placeholder={LOGIN_EXAMPLE}
                autoCapitalize="none"
                autoCorrect="off"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                className={fieldClass}
              />
            </Field>
            <div className="flex flex-col gap-1">
              <label htmlFor="login-password" className="text-[15px] text-muted">
                Passwort
              </label>
              <div className="flex gap-2">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className={`${fieldClass} min-w-0`}
                />
                <Button
                  aria-label={showPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  )}
                </Button>
              </div>
            </div>
            {needsCode && (
              <div className="flex flex-col gap-1">
                <label htmlFor="login-code" className="text-[15px] text-muted">
                  Code aus der Authenticator-App
                </label>
                <CodeInput id="login-code" value={codeInput} onChange={setCodeInput} />
              </div>
            )}
            {!isAndroidApp && (
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="h-5 w-5 accent-accent-500"
                />
                Angemeldet bleiben
              </label>
            )}
            <Button type="submit" variant="primary" fullWidth isLoading={isVerifying}>
              Anmelden
            </Button>
          </form>
        )}

        {stage === 'forgot' && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submitForgot();
            }}
          >
            <div>
              <h2 className="text-[17px] font-bold">Passwort vergessen</h2>
              <p className="mt-1 text-[15px] text-muted">
                Du bekommst einen Link per E-Mail und legst damit ein neues fest. Admins wenden sich
                an den Superuser.
              </p>
            </div>
            <Field label="E-Mail-Adresse">
              <input
                type="text"
                required
                autoFocus
                autoComplete="username"
                inputMode="email"
                placeholder={LOGIN_EXAMPLE}
                autoCapitalize="none"
                autoCorrect="off"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                className={fieldClass}
              />
            </Field>
            <div className="flex flex-wrap justify-end gap-2">
              <Button disabled={isVerifying} onClick={backToCredentials}>
                Zurück
              </Button>
              <Button type="submit" variant="primary" isLoading={isVerifying}>
                Link senden
              </Button>
            </div>
          </form>
        )}

        {stage === 'change_password' && (
          <PasswordChangeForm
            settings={settings}
            username={usernameInput.trim()}
            currentPassword={passwordInput}
            title="Eigenes Passwort festlegen"
            description={`Dein bisheriges Passwort ist nur vorläufig. Wähle jetzt ein eigenes mit mindestens ${OWN_PASSWORD_MIN_LENGTH} Zeichen. Verwende keines, das du schon woanders benutzt.`}
            submitLabel="Speichern und anmelden"
            onChanged={(newPassword) => {
              setPasswordInput(newPassword);
              void submitLogin(newPassword);
            }}
            onCancel={backToCredentials}
          />
        )}

        <div className="flex flex-col gap-3 border-t border-line pt-4 text-[15px] text-muted">
          {!canSendMail ? (
            <p>Zugangsdaten vergessen? Wende dich an die Admins.</p>
          ) : (
            stage === 'credentials' && (
              <div>
                <Button
                  variant="quiet"
                  onClick={() => {
                    setErrorMsg(null);
                    setOkMsg(null);
                    setStage('forgot');
                  }}
                >
                  Passwort vergessen?
                </Button>
              </div>
            )
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Copyright />
            <PrivacyLink />
            {/* Vor der Anmeldung gilt, was zuletzt für Mitglieder eingestellt war */}
            {!isAndroidApp && settings.memberPermissions?.canDownloadApp && (
              <a
                href={APK_DOWNLOAD_URL}
                download={APK_FILE_NAME}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 hover:bg-raised hover:text-fg"
              >
                <Smartphone className="h-4 w-4" aria-hidden="true" />
                Android-App
              </a>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
