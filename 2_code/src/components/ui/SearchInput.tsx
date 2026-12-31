import React, { useState } from 'react';

interface SearchInputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'value' | 'defaultValue' | 'onChange'
> {
  initialText: string;
  onType: (text: string) => void;
  /** Knopf zum Leeren, sichtbar sobald Text da ist */
  clearButton?: { className: string; label?: string; content: React.ReactNode };
}

/**
 * Suchfeld, das sich seinen Text selbst merkt. Jeder Buchstabe erscheint sofort und wartet nicht auf
 * die Liste. Gehört zu useDelayedSearch: `revision` als key, `query` als initialText, `type` als onType.
 */
export const SearchInput: React.FC<SearchInputProps> = ({
  initialText,
  onType,
  clearButton,
  type = 'text',
  ...inputProps
}) => {
  const [text, setText] = useState(initialText);

  function change(next: string) {
    setText(next);
    onType(next);
  }

  return (
    <>
      <input {...inputProps} type={type} value={text} onChange={(e) => change(e.target.value)} />
      {clearButton && text && (
        <button
          type="button"
          onClick={() => change('')}
          aria-label={clearButton.label}
          className={clearButton.className}
        >
          {clearButton.content}
        </button>
      )}
    </>
  );
};
