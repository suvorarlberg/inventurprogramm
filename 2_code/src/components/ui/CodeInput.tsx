import React from 'react';
import { fieldClass } from './Field';

/** Code-Feld für die 6 Ziffern aus der Authenticator-App */
export const CodeInput: React.FC<{
  value: string;
  onChange: (value: string) => void;
  id?: string;
}> = ({ value, onChange, id }) => (
  <input
    id={id}
    type="text"
    inputMode="numeric"
    autoComplete="one-time-code"
    maxLength={7}
    value={value}
    onChange={(e) => onChange(e.target.value.replace(/[^\d ]/g, ''))}
    className={`${fieldClass} tracking-[0.3em]`}
  />
);
