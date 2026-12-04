import { useCallback, useEffect, useState } from 'react';
import { AppSettings, MemberAccount } from '../types';
import { getStoredAccount, refreshSession, signOut } from '../utils/auth';
import { removeLegacyStorage } from '../state/storage';

/**
 * Wer angemeldet ist. Die Anmeldung liegt im authStore von PocketBase, ohne Empfang gilt der zuletzt
 * bekannte Stand. Beim Start, bei Empfang und beim Zurückkehren in die App fragt sie den Server neu,
 * weil sich Rolle oder Sperre inzwischen geändert haben können.
 */
export function useSession(settings: AppSettings) {
  const [account, setAccount] = useState<MemberAccount | null>(() => {
    removeLegacyStorage();
    return getStoredAccount(settings);
  });

  const logout = useCallback(() => {
    signOut(settings);
    setAccount(null);
  }, [settings]);

  useEffect(() => {
    if (!account) return;
    let cancelled = false;
    const check = () => {
      if (!navigator.onLine) return;
      void refreshSession(settings).then((fresh) => {
        if (cancelled) return;
        if (!fresh) {
          setAccount(null);
          return;
        }
        setAccount((prev) =>
          prev && prev.id === fresh.id && prev.role === fresh.role && prev.name === fresh.name
            ? prev
            : fresh,
        );
      });
    };
    check();
    const onVisible = () => document.visibilityState === 'visible' && check();
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // Nur bei An- und Abmeldung neu aufsetzen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id]);

  return { account, setAccount, logout };
}
