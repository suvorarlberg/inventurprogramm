import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

// Läuft auf dem Server (PocketBase), ist aber reines JavaScript und hier testbar
const require = createRequire(import.meta.url);
const totp = require('../../../server/pb_hooks/keller_totp.js') as {
  BASE32: string;
  codeForStep: (secret: string, step: number) => string;
  verifyCode: (secret: string, code: string, nowMs: number, lastStep: number) => number;
  otpauthUri: (secret: string, account: string, issuer: string) => string;
};

// Das Geheimnis aus RFC 6238 („12345678901234567890“) in Base32
const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('Einmal-Codes (2FA) auf dem Server', () => {
  it('rechnet wie in RFC 6238', () => {
    const at = (seconds: number) => totp.codeForStep(SECRET, Math.floor(seconds / 30));
    expect(at(59)).toBe('287082');
    expect(at(1111111109)).toBe('081804');
    expect(at(1234567890)).toBe('005924');
    expect(at(2000000000)).toBe('279037');
    expect(at(20000000000)).toBe('353130');
  });

  it('nimmt den aktuellen Code und einen Schritt Abweichung, aber jeden nur einmal', () => {
    const now = 1234567890 * 1000;
    const step = Math.floor(1234567890 / 30);
    expect(totp.verifyCode(SECRET, '005924', now, 0)).toBe(step);
    expect(totp.verifyCode(SECRET, '005 924', now, 0)).toBe(step);
    expect(totp.verifyCode(SECRET, '005924', now, step)).toBe(-1);
    expect(totp.verifyCode(SECRET, totp.codeForStep(SECRET, step - 1), now, 0)).toBe(step - 1);
    expect(totp.verifyCode(SECRET, totp.codeForStep(SECRET, step - 2), now, 0)).toBe(-1);
    expect(totp.verifyCode(SECRET, '12345', now, 0)).toBe(-1);
  });

  it('baut die Adresse für den QR-Code', () => {
    expect(totp.otpauthUri('ABC', 'admin@schuelerunion.at', 'Vereinskeller')).toBe(
      'otpauth://totp/Vereinskeller%3Aadmin%40schuelerunion.at?secret=ABC&issuer=Vereinskeller&algorithm=SHA1&digits=6&period=30',
    );
  });
});
