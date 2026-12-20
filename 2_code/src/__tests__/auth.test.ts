import { describe, expect, it } from 'vitest';
import {
  buildCredentialsText,
  checkNewPassword,
  findNamesWithoutAccount,
  sortAccountsByName,
  generateRandomMemberPassword,
  recordToAccount,
  responseField,
  toLoginEmail,
  toServerEmail,
} from '../utils/auth';
import type { MemberAccount } from '../types';
import { resolveMemberPermissions } from '../data/defaultData';

describe('Konten in PocketBase', () => {
  it('erzeugt lange, gut lesbare Zufallspasswörter', () => {
    const password = generateRandomMemberPassword();
    expect(password).toMatch(/^SU-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/);
    expect(password).not.toMatch(/[01lIO]/);
    expect(generateRandomMemberPassword()).not.toBe(password);
  });

  it('wandelt Kurzformen mit Umlauten in die E-Mail-Adresse um', () => {
    expect(toServerEmail('vorname27.nachname27')).toBe('vorname27.nachname27@schuelerunion.at');
    expect(toServerEmail('Admin')).toBe('admin@schuelerunion.at');
  });

  it('übernimmt die Rolle nur, wenn der Server „admin“ liefert', () => {
    const base = { id: 'abc', collectionId: 'u', collectionName: 'users', email: 'a@b.at' };
    expect(recordToAccount({ ...base, role: 'admin' }).role).toBe('admin');
    expect(recordToAccount({ ...base, role: 'Admin' }).role).toBe('mitglied');
    expect(recordToAccount({ ...base, role: '' }).role).toBe('mitglied');
    expect(recordToAccount({ ...base, isDisabled: true }).isDisabled).toBe(true);
  });

  it('liest den Grund aus PocketBase 0.22 (in data) und aus eigenen Antworten (oben)', () => {
    const old = { response: { code: 400, data: { kellerPassword: { code: 'x' } } } };
    const own = { response: { code: 400, kellerPassword: 'too_short' } };
    expect(responseField(old, 'kellerPassword')).toEqual({ code: 'x' });
    expect(responseField(own, 'kellerPassword')).toBe('too_short');
    expect(responseField(new Error('x'), 'kellerPassword')).toBeUndefined();
  });

  it('findet Namen aus der alten Liste, die noch kein Konto haben', () => {
    const existing: MemberAccount[] = [
      {
        id: '1',
        name: 'Vorname27 Nachname27',
        username: 'vorname27.nachname27@schuelerunion.at',
        role: 'mitglied',
      },
    ];
    expect(
      findNamesWithoutAccount(
        ['Vorname27 Nachname27', 'Vorname05 Nachname05', ' ', 'Vorname05 Nachname05'],
        existing,
      ),
    ).toEqual([
      { name: 'Vorname05 Nachname05', username: 'vorname05.nachname05@schuelerunion.at' },
    ]);
  });

  it('meldet ein Admin-Konto nicht als fehlend, auch wenn der Name einen anderen Benutzernamen ergäbe', () => {
    const admin: MemberAccount = {
      id: 'a1',
      name: 'Vorname08 Nachname08',
      username: 'admin@schuelerunion.at',
      role: 'admin',
    };
    expect(
      findNamesWithoutAccount(['Vorname08 Nachname08', 'Vorname08 Nachname08'], [admin]),
    ).toEqual([]);
  });

  it('schreibt das Passwort nur in die Zugangsdaten, wenn es bekannt ist', () => {
    const account = { name: 'Max Muster', username: 'max.muster@schuelerunion.at' };
    expect(buildCredentialsText(account, 'SU-aaaa-bbbb-cccc')).toContain(
      'Passwort: SU-aaaa-bbbb-cccc',
    );
    expect(buildCredentialsText(account)).toContain('nicht einsehbar');
  });
});

describe('Verbesserungen nach dem ersten Test', () => {
  it('findet das Konto auch, wenn man den vollen Namen eintippt', () => {
    expect(toServerEmail('Test Account')).toBe('test.account@schuelerunion.at');
    expect(toServerEmail('test.account')).toBe('test.account@schuelerunion.at');
  });

  it('nennt jede nicht erfüllte Passwort-Anforderung', () => {
    const unmet = (pw: string, repeat: string, old?: string) =>
      checkNewPassword(pw, repeat, old)
        .filter((r) => !r.met)
        .map((r) => r.label);
    expect(unmet('kurz', 'kurz')).toEqual(['Mindestens 10 Zeichen']);
    expect(unmet(' langespasswort', ' langespasswort')).toEqual([
      'Kein Leerzeichen am Anfang oder Ende',
    ]);
    expect(unmet('langespasswort', 'anderespasswort')).toEqual(['Beide Eingaben sind gleich']);
    expect(unmet('SU-abcd-efgh-ijkm', 'SU-abcd-efgh-ijkm', 'SU-abcd-efgh-ijkm')).toEqual([
      'Anders als das bisherige Passwort',
    ]);
    expect(unmet('gutesPasswort2026', 'gutesPasswort2026', 'SU-abcd')).toEqual([]);
  });

  it('sortiert Konten alphabetisch, Umlaute und Kleinschreibung richtig', () => {
    const acc = (name: string): MemberAccount => ({
      id: name,
      name,
      username: name,
      role: 'mitglied',
    });
    expect(
      sortAccountsByName([acc('paul'), acc('Ömer'), acc('Anna'), acc('Zoe')]).map((a) => a.name),
    ).toEqual(['Anna', 'Ömer', 'paul', 'Zoe']);
  });

  it('blendet die Android-App standardmäßig für alle aus', () => {
    expect(resolveMemberPermissions({ role: 'mitglied' }).canDownloadApp).toBe(false);
    expect(resolveMemberPermissions({ role: 'admin' }).canDownloadApp).toBe(false);
    expect(resolveMemberPermissions({ role: 'admin' }, undefined, true).canDownloadApp).toBe(true);
    expect(
      resolveMemberPermissions({ role: 'mitglied' }, { canDownloadApp: true }).canDownloadApp,
    ).toBe(true);
  });

  it('wendet Ausnahmen für einzelne Personen an', () => {
    const overrides = { u1: { canBook: false, canDoInitialInventory: true } };
    const person = resolveMemberPermissions(
      { role: 'mitglied', id: 'u1' },
      { canBook: true, canDoInitialInventory: false },
      false,
      overrides,
    );
    expect(person.canBook).toBe(false);
    expect(person.canDoInitialInventory).toBe(true);
    const other = resolveMemberPermissions(
      { role: 'mitglied', id: 'u2' },
      { canBook: true, canDoInitialInventory: false },
      false,
      overrides,
    );
    expect(other.canBook).toBe(true);
    expect(other.canDoInitialInventory).toBe(false);
  });

  it('lässt beim Anmelden nur die ganze Adresse gelten', () => {
    expect(toLoginEmail('Max.Mustermann@SchuelerUnion.at')).toBe('max.mustermann@schuelerunion.at');
    expect(toLoginEmail(' vorname27.nachname27@schuelerunion.at ')).toBe(
      'vorname27.nachname27@schuelerunion.at',
    );
    expect(toLoginEmail('max.mustermann')).toBeNull();
    expect(toLoginEmail('Max Mustermann')).toBeNull();
    expect(toLoginEmail('administrator')).toBeNull();
    expect(toLoginEmail('max@schuelerunion')).toBeNull();
  });
});
