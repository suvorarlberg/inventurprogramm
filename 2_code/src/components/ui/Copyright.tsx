import React from 'react';

/** Versionsnummer der App aus package.json */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '';

/** „© 2026 Elias Mathis · Version 2.1.0“. Die Jahreszahl kommt aus dem Datum des Geräts. */
export const copyrightText = () =>
  `© ${new Date().getFullYear()} Elias Mathis${APP_VERSION ? ` · Version ${APP_VERSION}` : ''}`;

export const Copyright: React.FC<{ className?: string }> = ({ className }) => (
  <span className={className}>{copyrightText()}</span>
);
