import React from 'react';
import { ClipboardCheck, Package, Settings, CheckCircle2, Users } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { buildLocationQrPayload } from '../utils/storageLocations';
import { QrScannerModal } from './QrScannerModal';
import { LocationAssignmentModal } from './LocationAssignmentModal';
import { MaintenanceAdminPanel } from './MaintenanceAdminPanel';
import { SubItemsModal } from './SubItemsModal';
import { CloneItemModal } from './CloneItemModal';
import { AdminViewProps, useAdminState } from './AdminView.state';
import { AdminInventoryTab } from './AdminInventoryTab';
import { AdminItemsTab } from './AdminItemsTab';
import { AdminCategoriesTab } from './AdminCategoriesTab';
import { AdminLocationsTab } from './AdminLocationsTab';
import { AdminCsvTab } from './AdminCsvTab';
import { AdminAccountsTab } from './AdminAccountsTab';
import { AdminPermissionsTab } from './AdminPermissionsTab';
import { AdminSecurityTab } from './AdminSecurityTab';
import { AdminTwoFactorTab } from './AdminTwoFactorTab';

export type { AdminViewProps } from './AdminView.state';

type AdminSection = ReturnType<typeof useAdminState>['adminSubTab'];

/** Vier Bereiche statt acht Reiter. Die Unterseiten erscheinen unter dem gewählten Bereich. */
const ADMIN_GROUPS: {
  id: string;
  label: string;
  icon: React.ElementType;
  sections: { id: AdminSection; label: string }[];
}[] = [
  {
    id: 'stock',
    label: 'Bestand',
    icon: ClipboardCheck,
    sections: [{ id: 'inventory', label: 'Zählung' }],
  },
  {
    id: 'items',
    label: 'Artikel',
    icon: Package,
    sections: [
      { id: 'items', label: 'Artikel' },
      { id: 'categories', label: 'Kategorien' },
      { id: 'locations', label: 'Stellplätze & QR' },
    ],
  },
  {
    id: 'members',
    label: 'Mitglieder',
    icon: Users,
    sections: [
      { id: 'users', label: 'Konten' },
      { id: 'permissions', label: 'Rechte' },
      { id: 'twofactor', label: '2FA' },
    ],
  },
  {
    id: 'settings',
    label: 'Einstellungen',
    icon: Settings,
    sections: [
      { id: 'settings', label: 'Server & Aushang' },
      { id: 'csv', label: 'Export & Backup' },
      { id: 'maintenance', label: 'Wartung' },
    ],
  },
];

export const AdminView: React.FC<AdminViewProps> = (props) => {
  const s = useAdminState(props);
  const {
    activeCategories,
    adminQuickSpotItem,
    adminSelectedSpot,
    adminSpotScannerOpen,
    adminSubItemsParent,
    adminSubTab,
    buildInitialCountState,
    cloningItem,
    formScannerMode,
    handleConfirmClone,
    itemForm,
    items,
    onAddSubItems,
    onAssignItemToParent,
    onDeleteItem,
    onUpdateItemLocation,
    onUpsertItem,
    printLabelSize,
    printMode,
    printQrMode,
    setAdminQuickSpotItem,
    setAdminSelectedSpot,
    setAdminSpotScannerOpen,
    setAdminSubItemsParent,
    setAdminSubTab,
    setCloningItem,
    setCounts,
    setFormScannerMode,
    setItemForm,
    settings,
    shareUrl,
    showBanner,
    spotsToPrint,
    statusMessage,
    isCurrentUserAdmin,
  } = s;
  // Mitglieder mit dem Recht zur Bestandszählung sehen nur die Zählung
  const groups = isCurrentUserAdmin ? ADMIN_GROUPS : ADMIN_GROUPS.slice(0, 1);
  const section: AdminSection = isCurrentUserAdmin ? adminSubTab : 'inventory';
  const activeGroup = groups.find((g) => g.sections.some((sec) => sec.id === section)) ?? groups[0];

  return (
    <div className="space-y-5 pb-20">
      {/* Druckbereich: Entweder Stellplatz-QR-Etiketten zum Ausschneiden ODER Kellertür-QR-Code */}
      {printMode === 'shelf_labels' && spotsToPrint.length > 0 ? (
        <div className="hidden print-only p-1 text-black bg-white">
          <div className="mb-2 pb-1 border-b border-control flex items-center justify-between text-xs">
            <span className="font-bold">
              {settings.clubName} – Stellplatz-QR-Codes zum Ausschneiden ({spotsToPrint.length}{' '}
              Stück)
            </span>
            <span>Regale: GER • TMR • TSR • MR (Ebenen 0–3)</span>
          </div>
          <div
            className={`grid gap-1.5 ${
              printLabelSize === 'compact_4col' ? 'grid-cols-4' : 'grid-cols-3'
            }`}
          >
            {spotsToPrint.map((spot) => {
              const qrPayload = buildLocationQrPayload(settings, spot.code, printQrMode);
              return (
                <div
                  key={spot.code}
                  className="print-label-card border border-dashed border-control rounded p-1.5 flex items-center gap-2 bg-white text-black"
                >
                  <div className="shrink-0 bg-white">
                    <QRCodeSVG
                      value={qrPayload}
                      size={
                        printLabelSize === 'compact_4col'
                          ? 44
                          : printLabelSize === 'standard_3col'
                            ? 52
                            : 64
                      }
                      level="M"
                    />
                  </div>
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="font-mono font-extrabold text-xs sm:text-sm text-black tracking-tight">
                      {spot.code}
                    </div>
                    <div className="text-[10px] font-bold text-black truncate mt-0.5">
                      {spot.shelfName}
                    </div>
                    <div className="text-[9px] font-semibold text-slate-800 mt-0.5">
                      {spot.levelAndSpotText}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="hidden print-only p-8 text-center space-y-6">
          <h1 className="text-3xl font-bold">{settings.clubName} – Digitale Kellerliste</h1>
          <p className="text-lg">
            Bitte jede <strong>Entnahme</strong>, <strong>Rückgabe</strong> und{' '}
            <strong>Befüllung</strong> kurz per Smartphone eintragen!
          </p>
          <div className="inline-block p-6 border-4 border-black rounded-lg">
            <QRCodeSVG value={shareUrl} size={260} />
          </div>
          <p className="text-base font-medium">
            Kamera öffnen & QR-Code scannen – kein Login oder Passwort für Buchungen nötig!
          </p>
        </div>
      )}

      {statusMessage && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-accent-500/20 border border-ok text-ok no-print">
          <CheckCircle2 className="w-5 h-5 text-ok shrink-0" />
          <span className="text-sm font-medium">{statusMessage}</span>
        </div>
      )}

      {/* Admin-Navigation: 4 Bereiche, darunter die Unterseiten des Bereichs */}
      <nav
        aria-label="Admin-Bereiche"
        className="bg-panel border border-line rounded-lg p-2 space-y-2 no-print"
      >
        <div className="flex items-stretch gap-2">
          <div className="grid flex-1 grid-cols-2 sm:grid-cols-4 gap-1.5">
            {groups.map((group) => {
              const Icon = group.icon;
              const active = group.id === activeGroup.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    if (active) return;
                    if (group.sections[0].id === 'inventory') {
                      setCounts(buildInitialCountState(items));
                    }
                    setAdminSubTab(group.sections[0].id);
                  }}
                  className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
                    active ? 'bg-accent-500 text-on-accent' : 'text-fg hover:bg-raised'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{group.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {activeGroup.sections.length > 1 && (
          <div className="flex flex-wrap gap-1 border-t border-line pt-2">
            {activeGroup.sections.map((sec) => {
              const active = sec.id === section;
              return (
                <button
                  key={sec.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setAdminSubTab(sec.id)}
                  className={`px-3 py-1.5 rounded-lg text-sm transition cursor-pointer ${
                    active
                      ? 'bg-raised text-fg font-semibold border border-control'
                      : 'text-muted hover:text-fg border border-transparent'
                  }`}
                >
                  {sec.label}
                </button>
              );
            })}
          </div>
        )}
      </nav>

      {/* Wartungsmodus (wie in SiP) */}
      {section === 'maintenance' && (
        <div className="no-print">
          <MaintenanceAdminPanel />
        </div>
      )}

      {/* SUB-TAB 1: ERSTINVENTUR & SCHNELLZÄHLUNG */}
      {section === 'inventory' && <AdminInventoryTab s={s} />}

      {/* SUB-TAB 2: ARTIKEL & KATEGORIEN VERWALTEN */}
      {section === 'items' && <AdminItemsTab s={s} />}

      {section === 'categories' && <AdminCategoriesTab s={s} />}

      {/* SUB-TAB 3: STELLPLÄTZE & QR-CODES (GER, TMR, TSR, MR) */}
      {section === 'locations' && <AdminLocationsTab s={s} />}

      {/* SUB-TAB 4: CSV / EXCEL IMPORT & EXPORT */}
      {section === 'csv' && <AdminCsvTab s={s} />}

      {/* SUB-TAB 4: PERSONEN, DATENBANK, QR-CODE & EINSTELLUNGEN */}
      {/* SUB-TAB 4: BENUTZER & KONTEN */}
      {section === 'users' && <AdminAccountsTab s={s} />}

      {/* SUB-TAB 5: RECHTEVERWALTUNG & ADMIN-BUTTON FREISCHALTUNG (SiP-STIL) */}
      {section === 'permissions' && <AdminPermissionsTab s={s} />}

      {section === 'twofactor' && <AdminTwoFactorTab settings={s.settings} />}

      {/* SUB-TAB 6: SERVER & AUSHANG */}
      {section === 'settings' && <AdminSecurityTab s={s} />}

      {/* Scanner/Auswahl-Modal für das Artikelformular im Admin-Bereich */}
      <QrScannerModal
        isOpen={formScannerMode !== null}
        onClose={() => setFormScannerMode(null)}
        items={items}
        initialMode={formScannerMode || 'camera'}
        title="Stellplatz für Artikel wählen"
        subtitle="Scanne den QR-Code am Regal oder wähle Regal (GER, TMR, TSR, MR), Ebene (0–3) & Platz (1–20)."
        currentLocationText={itemForm.location}
        onSelectLocation={(spot) => {
          setItemForm((prev) => ({ ...prev, location: spot.fullDisplayLabel }));
          setFormScannerMode(null);
        }}
        onClearLocation={() => {
          setItemForm((prev) => ({ ...prev, location: '' }));
          setFormScannerMode(null);
        }}
      />

      {/* Schnell-Zuweisung eines Stellplatzes direkt aus der Admin-Artikelliste */}
      <QrScannerModal
        isOpen={Boolean(adminQuickSpotItem)}
        onClose={() => setAdminQuickSpotItem(null)}
        items={items}
        title={
          adminQuickSpotItem ? `Stellplatz für „${adminQuickSpotItem.name}“` : 'Stellplatz zuweisen'
        }
        subtitle="Scanne den QR-Code am Regal oder wähle Regal (GER, TMR, TSR, MR), Ebene (0–3) & Platz (1–20)."
        currentLocationText={adminQuickSpotItem?.location}
        onSelectLocation={(spot) => {
          if (adminQuickSpotItem) {
            if (onUpdateItemLocation) {
              onUpdateItemLocation(adminQuickSpotItem.id, spot.fullDisplayLabel);
            } else {
              onUpsertItem({
                ...adminQuickSpotItem,
                location: spot.fullDisplayLabel,
                updatedAt: new Date().toISOString(),
              });
            }
            showBanner(
              `Stellplatz „${spot.fullDisplayLabel}“ wurde „${adminQuickSpotItem.name}“ zugewiesen.`,
            );
          }
          setAdminQuickSpotItem(null);
        }}
        onClearLocation={() => {
          if (adminQuickSpotItem) {
            if (onUpdateItemLocation) {
              onUpdateItemLocation(adminQuickSpotItem.id, undefined);
            } else {
              onUpsertItem({
                ...adminQuickSpotItem,
                location: undefined,
                updatedAt: new Date().toISOString(),
              });
            }
          }
          setAdminQuickSpotItem(null);
        }}
      />

      {/* Scanner unter „Artikel → Stellplätze & QR“ zum Öffnen eines Stellplatzes */}
      <QrScannerModal
        isOpen={adminSpotScannerOpen}
        onClose={() => setAdminSpotScannerOpen(false)}
        items={items}
        title="Stellplatz-QR scannen oder wählen"
        subtitle="Scanne ein Etikett, um diesem Stellplatz anschließend per Klick Artikel zuzuweisen."
        onSelectLocation={(spot) => {
          setAdminSpotScannerOpen(false);
          setAdminSelectedSpot(spot);
        }}
      />

      {/* Stellplatz-Zuweisungs-Modal unter „Artikel → Stellplätze & QR“ */}
      <LocationAssignmentModal
        spot={adminSelectedSpot}
        items={items}
        onClose={() => setAdminSelectedSpot(null)}
        onAssignItemToSpot={(itemId, spot) => {
          if (onUpdateItemLocation) {
            onUpdateItemLocation(itemId, spot ? spot.fullDisplayLabel : undefined);
          } else {
            const target = items.find((i) => i.id === itemId);
            if (target) {
              onUpsertItem({
                ...target,
                location: spot ? spot.fullDisplayLabel : undefined,
                updatedAt: new Date().toISOString(),
              });
            }
          }
        }}
        onSwitchSpotRequest={() => {
          setAdminSelectedSpot(null);
          setAdminSpotScannerOpen(true);
        }}
        onManageSubItems={(parentItem) => {
          setAdminSelectedSpot(null);
          setAdminSubItemsParent(parentItem);
        }}
      />

      {/* Unterartikel / Kisten-Inhalt verwalten Modal im Admin-Bereich */}
      <SubItemsModal
        parentItem={
          adminSubItemsParent
            ? items.find((i) => i.id === adminSubItemsParent.id) || adminSubItemsParent
            : null
        }
        items={items}
        onClose={() => setAdminSubItemsParent(null)}
        onAddSubItems={(parentItem, newSubs) => {
          if (onAddSubItems) {
            onAddSubItems(parentItem, newSubs);
          } else {
            newSubs.forEach((s) => onUpsertItem(s));
          }
          showBanner(
            `${newSubs.length} Unterartikel in „${parentItem.name}“ angelegt (gleicher Stellplatz).`,
          );
        }}
        onAssignExistingItemToParent={(itemId, parentItem) => {
          if (onAssignItemToParent) {
            onAssignItemToParent(itemId, parentItem);
          } else {
            const target = items.find((i) => i.id === itemId);
            if (target) {
              onUpsertItem({
                ...target,
                parentItemId: parentItem ? parentItem.id : undefined,
                location: parentItem ? parentItem.location || target.location : target.location,
                updatedAt: new Date().toISOString(),
              });
            }
          }
        }}
        onDeleteSubItem={onDeleteItem}
        onChangeParentLocationRequest={(parentItem) => {
          setAdminSubItemsParent(null);
          setAdminQuickSpotItem(parentItem);
        }}
        onCloneParentItem={(parentItem) => {
          setAdminSubItemsParent(null);
          setCloningItem(parentItem);
        }}
      />

      {/* Bestätigungsfenster zum Klonen eines Artikels inkl. Unterartikeln */}
      {cloningItem && (
        <CloneItemModal
          sourceItem={cloningItem}
          items={items}
          categories={activeCategories}
          onClose={() => setCloningItem(null)}
          onConfirmClone={handleConfirmClone}
          onOpenLocationScanner={(currentLoc, _applyLoc) => {
            // Scanner für Stellplatz-Auswahl öffnen
            setAdminSelectedSpot(null);
            setAdminQuickSpotItem({
              id: 'temp-clone-target',
              name: cloningItem.name,
              category: cloningItem.category,
              unit: cloningItem.unit,
              allowFractions: false,
              isReturnable: false,
              quantity: 0,
              minStock: 0,
              location: currentLoc,
              aliases: [],
              updatedAt: new Date().toISOString(),
            });
          }}
        />
      )}
    </div>
  );
};
