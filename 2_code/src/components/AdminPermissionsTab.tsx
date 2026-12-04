import React from 'react';
import { MemberPermissions } from '../types';
import { resolveMemberPermissions } from '../data/defaultData';
import type { AdminState } from './AdminView.state';
import { RoleBadge } from './ui/RoleBadge';
import { Notice } from './ui/Field';

/** Bereiche der App mit den Rechten, die dazu gehören (wie „sichtbar“ und „bearbeitbar“ in SiP) */
const AREAS: {
  label: string;
  rights: { key: keyof MemberPermissions; label: string }[];
}[] = [
  {
    label: 'Buchen',
    rights: [
      { key: 'canViewInventory', label: 'sehen' },
      { key: 'canBook', label: 'entnehmen und zurückgeben' },
    ],
  },
  {
    label: 'Einkauf',
    rights: [
      { key: 'canViewShoppingList', label: 'sehen' },
      { key: 'canRestock', label: 'befüllen und einkaufen' },
    ],
  },
  {
    label: 'Kellerliste',
    rights: [{ key: 'canViewKellerlisten', label: 'sehen und bearbeiten' }],
  },
  { label: 'Logbuch', rights: [{ key: 'canViewHistory', label: 'sehen' }] },
  {
    label: 'Bestand zählen',
    rights: [{ key: 'canDoInitialInventory', label: 'erlaubt' }],
  },
  {
    label: 'Android-App',
    rights: [{ key: 'canDownloadApp', label: 'Knopf zum Herunterladen' }],
  },
];

/** Bei Admins lässt sich nur der Knopf für die Android-App ausschalten, sonst dürfen sie alles */
const ADMIN_EDITABLE: (keyof MemberPermissions)[] = ['canDownloadApp'];

/** Rechteverwaltung: was die Rolle „Mitglied“ darf. Admins dürfen immer alles. */
export const AdminPermissionsTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const { settings, onUpdateSettings, showBanner } = s;
  const memberRights = resolveMemberPermissions({ role: 'mitglied' }, settings.memberPermissions);

  const adminRights = resolveMemberPermissions(
    { role: 'admin' },
    settings.memberPermissions,
    settings.adminCanDownloadApp,
  );

  function change(role: 'admin' | 'mitglied', key: keyof MemberPermissions, checked: boolean) {
    if (role === 'admin') {
      onUpdateSettings({ ...settings, adminCanDownloadApp: checked });
      showBanner('Die Einstellung für Admins ist gespeichert.');
      return;
    }
    onUpdateSettings({
      ...settings,
      memberPermissions: { ...memberRights, [key]: checked },
    });
    showBanner('Die Rechte für Mitglieder sind gespeichert.');
  }

  const cards: {
    role: 'admin' | 'mitglied';
    rights: MemberPermissions;
    isEditable: (key: keyof MemberPermissions) => boolean;
  }[] = [
    { role: 'mitglied', rights: memberRights, isEditable: () => true },
    {
      role: 'admin',
      rights: adminRights,
      isEditable: (key) => ADMIN_EDITABLE.includes(key),
    },
  ];

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-line bg-panel p-4 sm:p-5 no-print">
      <div>
        <h2 className="text-[21px] font-bold">Rechte</h2>
        <p className="mt-1 max-w-[65ch] text-[15px] text-muted">
          Es gibt zwei Rollen. Admins dürfen alles, auch Konten und Artikel verwalten. Für
          Mitglieder legst du hier fest, was sie sehen und tun dürfen. Das gilt auf allen Geräten,
          sobald sie sich abgleichen.
        </p>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {cards.map(({ role, rights, isEditable }) => (
          <div key={role} className="rounded-lg border border-line bg-page p-4">
            <h3 className="mb-2">
              <RoleBadge role={role} />
            </h3>
            {AREAS.map((area) => (
              <div
                key={area.label}
                className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line py-1"
              >
                <span className="font-medium">{area.label}</span>
                <div className="flex flex-wrap gap-x-4">
                  {area.rights.map(({ key, label }) => {
                    const editable = isEditable(key);
                    return (
                      <label
                        key={key}
                        className={`flex min-h-11 items-center gap-2 text-[15px] text-muted ${
                          editable ? 'cursor-pointer' : 'cursor-not-allowed'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-accent-500"
                          checked={rights[key]}
                          disabled={!editable}
                          onChange={(e) => change(role, key, e.target.checked)}
                        />
                        {label}
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      <Notice tone="info">
        Die Android-App ist vorerst stillgelegt. Ihr Knopf erscheint nur, wo du ihn hier
        einschaltest. Auf der Anmeldeseite gilt die Einstellung für Mitglieder.
      </Notice>
      <Notice tone="info">
        Diese Einstellung blendet Bereiche aus und sperrt Knöpfe. Der Server prüft bisher nur, ob
        jemand angemeldet und nicht gesperrt ist.
      </Notice>
    </section>
  );
};
