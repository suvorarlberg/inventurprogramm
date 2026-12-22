import { describe, expect, it } from 'vitest';
import { describeScanError, isAppleApp, restoreMissing } from '../utils/apple';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe('Apple-App', () => {
  it('ist im Browser nicht aktiv', () => {
    expect(isAppleApp()).toBe(false);
  });

  it('holt die Zweitkopie zurück, wenn der Speicher leer ist', () => {
    const storage = fakeStorage();
    expect(restoreMissing(storage, { artikel: '[1]', buchungen: '[2]' })).toBe(true);
    expect(Object.fromEntries(storage.data)).toEqual({ artikel: '[1]', buchungen: '[2]' });
  });

  it('überschreibt vorhandene Daten nie, auch nicht teilweise', () => {
    const storage = fakeStorage({ artikel: '[neu]' });
    expect(restoreMissing(storage, { artikel: '[alt]', buchungen: '[alt]' })).toBe(false);
    expect(Object.fromEntries(storage.data)).toEqual({ artikel: '[neu]' });
  });

  it('macht ohne Zweitkopie nichts', () => {
    expect(restoreMissing(fakeStorage(), {})).toBe(false);
  });

  it('erklärt, warum der Scanner nicht startet', () => {
    expect(describeScanError({ code: 'DENIED' })).toContain('Einstellungen');
    expect(describeScanError({ code: 'NO_CAMERA' })).toContain('keine Kamera');
    expect(describeScanError(new Error('x'))).toContain('noch einmal');
  });
});
