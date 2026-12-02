import React from 'react';

/** „© 2026 Elias Mathis“. Die Jahreszahl kommt aus dem Datum des Geräts. */
export const copyrightText = () => `© ${new Date().getFullYear()} Elias Mathis`;

export const Copyright: React.FC<{ className?: string }> = ({ className }) => (
  <span className={className}>{copyrightText()}</span>
);
