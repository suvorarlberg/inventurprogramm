import { describe, expect, it } from 'vitest';
import { parseMaintenanceRecord, toServerEmail } from '../utils/maintenance';

describe('Wartungsmodus', () => {
  it('liest den Datensatz vom Server', () => {
    expect(parseMaintenanceRecord({ active: true, message: 'Freitag, 18 Uhr' })).toEqual({
      active: true,
      message: 'Freitag, 18 Uhr',
    });
  });

  it('behandelt unbekannte Werte als ausgeschaltet', () => {
    expect(parseMaintenanceRecord(null)).toEqual({ active: false, message: '' });
    expect(parseMaintenanceRecord({ active: 'true' })).toEqual({ active: false, message: '' });
  });

  it('wandelt Kurzformen in die E-Mail-Adresse um', () => {
    expect(toServerEmail('admin')).toBe('admin@schuelerunion.at');
    expect(toServerEmail(' Max.Muster ')).toBe('max.muster@schuelerunion.at');
    expect(toServerEmail('Administrator')).toBe('admin@schuelerunion.at');
    expect(toServerEmail('jemand@beispiel.at')).toBe('jemand@beispiel.at');
  });
});
