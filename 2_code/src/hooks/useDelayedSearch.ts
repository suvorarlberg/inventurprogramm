import { startTransition, useEffect, useRef, useState } from 'react';

/** So lange wartet die Liste nach dem letzten Buchstaben */
const SEARCH_DELAY_MS = 150;

/**
 * Suche, bei der das Feld (ui/SearchInput) jeden Buchstaben sofort zeigt und die Liste nach einer
 * kurzen Pause nachzieht. So hält eine lange Liste die Eingabe nicht auf.
 */
export function useDelayedSearch() {
  /** Danach wird gefiltert */
  const [query, setQuery] = useState('');
  // Zählt hoch, wenn die App die Suche setzt. Als key am Feld übernimmt es dann den neuen Text.
  const [revision, setRevision] = useState(0);
  const typed = useRef('');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Beim Tippen */
  function type(text: string) {
    typed.current = text;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => startTransition(() => setQuery(text)), SEARCH_DELAY_MS);
  }

  /** Von außen setzen, z. B. nach einem QR-Scan */
  function set(text: string) {
    window.clearTimeout(timer.current);
    typed.current = text;
    setQuery(text);
    setRevision((n) => n + 1);
  }

  /** Getippten Text sofort übernehmen, z. B. bevor er in ein Formular kommt */
  function applyNow() {
    window.clearTimeout(timer.current);
    setQuery(typed.current);
  }

  return { query, revision, type, set, applyNow };
}
