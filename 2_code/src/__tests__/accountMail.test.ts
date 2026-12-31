import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { clubMailProblem, membersWithoutMail, parsePasswordLink } from '../utils/accountMail';
import { buildMemberUsername, nameFromAddress } from '../data/defaultData';
import { OWN_PASSWORD_MIN_LENGTH } from '../utils/auth';

const mail = createRequire(import.meta.url)('../../../server/pb_hooks/keller_mail.js');

describe('E-Mail-Adressen und Links', () => {
  it('nimmt nur Vereinsadressen', () => {
    expect(clubMailProblem(' Lena.Baecker@schuelerunion.at ')).toBeNull();
    expect(clubMailProblem('lena@gmail.com')).toContain('Vereinsadresse');
    expect(clubMailProblem('lena@boese-schuelerunion.at')).toContain('Vereinsadresse');
    expect(clubMailProblem('lena.bäcker@schuelerunion.at')).toContain('ohne Umlaute');
    expect(clubMailProblem('lena')).toContain('vollständige');
  });

  it('schlägt aus der Adresse den Namen vor', () => {
    for (const name of [
      'Mia Muster',
      'Anna-Lena Bäcker',
      'Jürgen Müller-Köhler',
      'Manuel Bauer',
      'Michaela Neuer',
      'Samuel Böll',
      'Noel Quer',
      'Zoe Schütz',
    ]) {
      expect(nameFromAddress(buildMemberUsername(name))).toBe(name);
    }
    expect(nameFromAddress('mia.muster')).toBe('Mia Muster');
    expect(nameFromAddress('')).toBe('');
  });

  it('liest den Link, den der Server verschickt', () => {
    const token = `aaa.${Buffer.from('{"email":"a.b@schuelerunion.at"}').toString('base64url')}.c-c_c`;
    const hash = new URL(mail.APP_LINK + token).hash;
    expect(parsePasswordLink(hash)).toEqual({ token, email: 'a.b@schuelerunion.at' });
    expect(parsePasswordLink('#passwort=kaputt')).toBeNull();
    expect(parsePasswordLink('')).toBeNull();
  });

  it('findet Mitglieder ohne bestätigte Adresse', () => {
    const base = { name: 'A', username: 'a@schuelerunion.at' };
    expect(
      membersWithoutMail([
        { ...base, id: '1', role: 'mitglied' },
        { ...base, id: '2', role: 'mitglied', hasRealEmail: true },
        { ...base, id: '3', role: 'mitglied', isDisabled: true },
        { ...base, id: '4', role: 'admin' },
      ]).map((a) => a.id),
    ).toEqual(['1']);
  });
});

describe('Server-Regeln für E-Mails (keller_mail.js)', () => {
  it('sendet nur an bestätigte Adressen aktiver Mitglieder', () => {
    const ok = { email: 'a@b.at', role: 'mitglied', isDisabled: false, realEmail: true };
    expect(mail.mailBlockedReason(ok)).toBe('');
    expect(mail.mailBlockedReason({ ...ok, realEmail: false })).toBe('no_address');
    expect(mail.mailBlockedReason({ ...ok, isDisabled: true })).toBe('disabled');
    expect(mail.mailBlockedReason({ ...ok, role: 'admin' })).toBe('admin');
  });

  it('prüft Passwörter wie die App', () => {
    expect(mail.passwordProblem('x'.repeat(OWN_PASSWORD_MIN_LENGTH))).toBe('');
    expect(mail.passwordProblem('x'.repeat(OWN_PASSWORD_MIN_LENGTH - 1))).toBe('too_short');
    expect(mail.passwordProblem(' xxxxxxxxxxxx')).toBe('spaces');
    expect(mail.passwordProblem('ä'.repeat(36))).toBe('too_long');
  });

  it('macht Namen in der E-Mail unschädlich', () => {
    const { html } = mail.inviteMail({ name: '<img src=x>', email: 'a@b.at' }, 't', true);
    expect(html).toContain('&lt;img src=x&gt;');
    expect(html).not.toContain('<img');
  });
});
