import React from 'react';
import logo from '../assets/logo.svg';
import { AppSettings } from '../types';
import { confirmPasswordLink, PasswordLink } from '../utils/accountMail';
import { OWN_PASSWORD_MIN_LENGTH } from '../utils/auth';
import { PasswordChangeForm } from './PasswordChangeForm';
import { PrivacyLink } from './ui/PrivacyLink';

/** Seite hinter dem Link aus der E-Mail: eigenes Passwort festlegen, ohne das alte zu kennen */
export const PasswordLinkView: React.FC<{
  link: PasswordLink;
  settings: AppSettings;
  onDone: () => void;
  onCancel: () => void;
}> = ({ link, settings, onDone, onCancel }) => {
  const description = `${link.email ? `Für ${link.email}. ` : ''}Mindestens ${OWN_PASSWORD_MIN_LENGTH} Zeichen. Verwende keines, das du schon woanders benutzt.`;
  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-4 text-fg">
      <main className="flex w-full max-w-md flex-col gap-5 rounded-lg border border-line bg-panel p-5 sm:p-7">
        <div className="flex items-center gap-3">
          <img src={logo} alt="" className="h-12 w-12 shrink-0 object-contain" />
          <h1 className="text-[21px] leading-tight font-bold">Inventurprogramm</h1>
        </div>
        <PasswordChangeForm
          settings={settings}
          username={link.email}
          currentPassword=""
          title="Passwort festlegen"
          description={description}
          submitLabel="Passwort speichern"
          submit={(password) => confirmPasswordLink(settings, link.token, password)}
          onChanged={onDone}
          onCancel={onCancel}
        />
        <div className="border-t border-line pt-4 text-[15px] text-muted">
          <PrivacyLink />
        </div>
      </main>
    </div>
  );
};
