import { describe, expect, it } from 'vitest';
import { isNewerVersion, isUpdateAvailable } from '../utils/appUpdate';

describe('Update der Android-App', () => {
  it('erkennt neuere Versionen an jeder Stelle', () => {
    expect(isNewerVersion('2.3.1', '2.3.0')).toBe(true);
    expect(isNewerVersion('2.4.0', '2.3.9')).toBe(true);
    expect(isNewerVersion('3.0.0', '2.9.9')).toBe(true);
    expect(isNewerVersion('2.10.0', '2.9.0')).toBe(true);
  });

  it('meldet gleiche und ältere Versionen nicht', () => {
    expect(isNewerVersion('2.3.0', '2.3.0')).toBe(false);
    expect(isNewerVersion('2.2.9', '2.3.0')).toBe(false);
    // Webseite offline aus dem Speicher, App schon neuer
    expect(isNewerVersion('2.3.0', '3.0.0')).toBe(false);
  });

  it('meldet im Browser nie ein Update', async () => {
    expect(await isUpdateAvailable('99.0.0')).toBe(false);
  });
});
