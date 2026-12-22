import React, { useEffect, useMemo, useState } from 'react';
import { isAppleApp } from '../utils/apple';
import { MemberAccount, MemberPermissions } from '../types';
import { resolveMemberPermissions } from '../data/defaultData';
import { listAccounts, sortAccountsByName } from '../utils/auth';
import { pushConfigToPocketBase } from '../utils/pocketbaseSync';
import type { AdminState } from './AdminView.state';
import { RoleBadge } from './ui/RoleBadge';
import { Button } from './ui/Button';
import { Field, fieldClass, Notice } from './ui/Field';
import { showMessage } from './ui/dialogs';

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
    label: 'Inventur',
    rights: [{ key: 'canDoInitialInventory', label: 'sehen und zählen' }],
  },
  {
    label: 'Artikel',
    rights: [{ key: 'canCreateItems', label: 'neue anlegen' }],
  },
  {
    label: 'Android-App',
    rights: [{ key: 'canDownloadApp', label: 'Knopf zum Herunterladen' }],
  },
];

/** In der Apple-App geht es nicht um Apps für andere Geräte */
const VISIBLE_AREAS = isAppleApp() ? AREAS.filter((a) => a.label !== 'Android-App') : AREAS;

/** Bei Admins lässt sich nur der Knopf für die Android-App ausschalten, sonst dürfen sie alles */
const ADMIN_EDITABLE: (keyof MemberPermissions)[] = ['canDownloadApp'];

type Overrides = Record<string, Partial<MemberPermissions>>;

interface Draft {
  memberPermissions: MemberPermissions;
  adminCanDownloadApp: boolean;
  memberOverrides: Overrides;
}

/**
 * Rechteverwaltung wie in SiP: was die Rolle „Mitglied“ darf, Ausnahmen für einzelne Personen.
 * Änderungen gelten erst nach „Rechte speichern“.
 */
export const AdminPermissionsTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const { settings, onUpdateSettings } = s;

  const saved: Draft = useMemo(
    () => ({
      memberPermissions: resolveMemberPermissions({ role: 'mitglied' }, settings.memberPermissions),
      adminCanDownloadApp: Boolean(settings.adminCanDownloadApp),
      memberOverrides: settings.memberOverrides ?? {},
    }),
    [settings.memberPermissions, settings.adminCanDownloadApp, settings.memberOverrides],
  );
  const [draft, setDraft] = useState<Draft>(saved);
  const [dirty, setDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Kommt ein neuer Stand vom Server und hier ist nichts offen, wird er übernommen
  useEffect(() => {
    if (!dirty) setDraft(saved);
  }, [saved, dirty]);

  const [members, setMembers] = useState<MemberAccount[] | null>(null);
  const [personId, setPersonId] = useState('');
  useEffect(() => {
    listAccounts(settings)
      .then((list) => setMembers(sortAccountsByName(list.filter((a) => a.role === 'mitglied'))))
      .catch(() => setMembers([]));
    // Nur beim Öffnen laden
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const person = members?.find((m) => m.id === personId);

  const adminRights = resolveMemberPermissions(
    { role: 'admin' },
    undefined,
    draft.adminCanDownloadApp,
  );

  function changeRole(role: 'admin' | 'mitglied', key: keyof MemberPermissions, checked: boolean) {
    setDraft((prev) =>
      role === 'admin'
        ? { ...prev, adminCanDownloadApp: checked }
        : { ...prev, memberPermissions: { ...prev.memberPermissions, [key]: checked } },
    );
    setDirty(true);
  }

  function changePerson(id: string, key: keyof MemberPermissions, value: 'role' | 'yes' | 'no') {
    setDraft((prev) => {
      const own = { ...prev.memberOverrides[id] };
      if (value === 'role') delete own[key];
      else own[key] = value === 'yes';
      const memberOverrides = { ...prev.memberOverrides };
      if (Object.keys(own).length) memberOverrides[id] = own;
      else delete memberOverrides[id];
      return { ...prev, memberOverrides };
    });
    setDirty(true);
  }

  async function save() {
    setIsSaving(true);
    // Ausnahmen gelöschter Konten nicht weiter mitspeichern
    const ids = members ? new Set(members.map((m) => m.id)) : null;
    const memberOverrides = Object.fromEntries(
      Object.entries(draft.memberOverrides).filter(([id]) => !ids || ids.has(id)),
    );
    const next = { ...settings, ...draft, memberOverrides };
    try {
      const ok = await pushConfigToPocketBase(
        next,
        [],
        ['memberPermissions', 'adminCanDownloadApp', 'memberOverrides'],
      );
      if (!ok) throw new Error('offline');
      onUpdateSettings(next);
      setDirty(false);
      showMessage(
        'Die Rechte sind gespeichert. Sie gelten auf allen Geräten beim nächsten Abgleich.',
        'ok',
      );
    } catch {
      showMessage(
        'Die Rechte wurden nicht gespeichert. Prüfe die Verbindung und versuche es noch einmal.',
        'no',
      );
    } finally {
      setIsSaving(false);
    }
  }

  function discard() {
    setDraft(saved);
    setDirty(false);
  }

  const cards: {
    role: 'admin' | 'mitglied';
    rights: MemberPermissions;
    isEditable: (key: keyof MemberPermissions) => boolean;
  }[] = [
    { role: 'mitglied', rights: draft.memberPermissions, isEditable: () => true },
    { role: 'admin', rights: adminRights, isEditable: (key) => ADMIN_EDITABLE.includes(key) },
  ];

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-line bg-panel p-4 sm:p-5 no-print">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[21px] font-bold">Rechte</h2>
          <p className="mt-1 max-w-[65ch] text-[15px] text-muted">
            Es gibt zwei Rollen. Admins dürfen alles, auch Konten und Artikel verwalten. Für
            Mitglieder legst du hier fest, was sie sehen und tun dürfen, und darunter Ausnahmen für
            einzelne Personen.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {dirty && (
            <Button disabled={isSaving} onClick={discard}>
              Verwerfen
            </Button>
          )}
          <Button
            variant="primary"
            disabled={!dirty}
            isLoading={isSaving}
            onClick={() => void save()}
          >
            Rechte speichern
          </Button>
        </div>
      </div>
      {dirty && <Notice>Noch nicht gespeichert.</Notice>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {cards.map(({ role, rights, isEditable }) => (
          <div key={role} className="rounded-lg border border-line bg-page p-4">
            <h3 className="mb-2">
              <RoleBadge role={role} />
            </h3>
            {VISIBLE_AREAS.map((area) => (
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
                          onChange={(e) => changeRole(role, key, e.target.checked)}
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

      <div className="flex flex-col gap-3 rounded-lg border border-line bg-page p-4">
        <h3 className="text-[17px] font-semibold">Ausnahmen für einzelne Personen</h3>
        {members === null ? (
          <p className="text-muted">Die Konten werden geladen …</p>
        ) : members.length === 0 ? (
          <p className="text-muted">Es gibt noch keine Mitglieder-Konten.</p>
        ) : (
          <Field label="Person">
            <select
              value={personId}
              onChange={(e) => setPersonId(e.target.value)}
              className={fieldClass}
            >
              <option value="">Bitte auswählen</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {draft.memberOverrides[m.id] ? ' (mit Ausnahme)' : ''}
                </option>
              ))}
            </select>
          </Field>
        )}
        {person && (
          <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
            {VISIBLE_AREAS.flatMap((area) =>
              area.rights.map(({ key, label }) => {
                const own = draft.memberOverrides[person.id]?.[key];
                const value = typeof own === 'boolean' ? (own ? 'yes' : 'no') : 'role';
                const fromRole = draft.memberPermissions[key];
                return (
                  <Field key={key} label={`${area.label}: ${label}`}>
                    <select
                      value={value}
                      onChange={(e) =>
                        changePerson(person.id, key, e.target.value as 'role' | 'yes' | 'no')
                      }
                      className={fieldClass}
                    >
                      <option value="role">Wie die Rolle ({fromRole ? 'ja' : 'nein'})</option>
                      <option value="yes">Ja</option>
                      <option value="no">Nein</option>
                    </select>
                  </Field>
                );
              }),
            )}
          </div>
        )}
      </div>

      {!isAppleApp() && (
        <Notice tone="info">
          Die Android-App ist vorerst stillgelegt. Ihr Knopf erscheint nur, wo du ihn hier
          einschaltest. Auf der Anmeldeseite gilt die Einstellung für Mitglieder.
        </Notice>
      )}
      <Notice tone="info">
        Diese Rechte blenden Bereiche aus und sperren Knöpfe. Der Server schützt zusätzlich die
        Einstellungen und Artikel: Nur Admins dürfen sie anlegen, umbenennen oder löschen.
      </Notice>
    </section>
  );
};
