import React from 'react';

/** Aussehen für Eingabefelder, Auswahllisten und Textfelder */
export const fieldClass =
  'w-full min-h-12 rounded-lg border border-control bg-page px-3.5 py-2.5 text-base text-fg placeholder:text-muted disabled:opacity-60';

/** Beschriftung über einem Feld */
export const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({
  label,
  hint,
  children,
}) => (
  <label className="flex min-w-0 flex-col gap-1 text-[15px] text-muted">
    {label}
    {children}
    {hint && <span>{hint}</span>}
  </label>
);

/** Meldung, zum Beispiel ein Fehler oder eine Bestätigung. Nie nur an der Farbe erkennbar. */
export const Notice: React.FC<{ tone?: 'info' | 'ok' | 'no'; children: React.ReactNode }> = ({
  tone = 'info',
  children,
}) => (
  <div
    role={tone === 'no' ? 'alert' : 'status'}
    className={`rounded-lg border px-3.5 py-3 ${
      tone === 'no'
        ? 'border-no text-no'
        : tone === 'ok'
          ? 'border-ok text-ok'
          : 'border-line text-muted'
    }`}
  >
    {children}
  </div>
);
