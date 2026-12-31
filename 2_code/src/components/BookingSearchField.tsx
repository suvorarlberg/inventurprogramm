import React, { useState } from 'react';
import { Search } from 'lucide-react';

interface BookingSearchFieldProps {
  initialText: string;
  onType: (text: string) => void;
  onFocusChange: (focused: boolean) => void;
}

/**
 * Suchfeld beim Buchen. Merkt sich den Text selbst, damit jeder Buchstabe sofort erscheint und nicht
 * auf die Artikelliste wartet. Setzt die App die Suche (z. B. nach einem QR-Scan), bekommt das Feld
 * einen neuen key und startet mit dem neuen Text.
 */
export const BookingSearchField: React.FC<BookingSearchFieldProps> = ({
  initialText,
  onType,
  onFocusChange,
}) => {
  const [text, setText] = useState(initialText);

  function change(next: string) {
    setText(next);
    onType(next);
  }

  return (
    <div className="relative min-w-0 flex-1">
      <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
      <input
        type="text"
        value={text}
        onChange={(e) => change(e.target.value)}
        onFocus={() => onFocusChange(true)}
        onBlur={() => onFocusChange(false)}
        aria-label="Artikel oder Stellplatz suchen"
        placeholder="Artikel oder Stellplatz suchen (z. B. Bier, GER-E0-P01)..."
        className="w-full pl-9 pr-8 py-2 rounded-lg bg-panel border border-line focus:border-fg focus:outline-none text-sm text-fg placeholder:text-muted"
      />
      {text && (
        <button
          type="button"
          onClick={() => change('')}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted hover:text-fg cursor-pointer"
        >
          ✕
        </button>
      )}
    </div>
  );
};
