import React from 'react';
import { Box, Check, ChevronDown, Copy, QrCode } from 'lucide-react';
import { SpiceFillLevel, UnitProfile } from '../types';
import { SPICE_FILL_CONFIG } from '../utils/units';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import type { AdminState } from './AdminView.state';

const FORM_ID = 'admin-item-form';

/** Artikel anlegen oder bearbeiten, als Fenster. Selten gebrauchte Angaben sind eingeklappt. */
export const AdminItemForm: React.FC<{ s: AdminState }> = ({ s }) => {
  const {
    activeCategories,
    closeItemForm,
    editingItem,
    handleSaveItemForm,
    inlineCategoryName,
    inlineNewCategoryMode,
    itemForm,
    itemFormOpen,
    items,
    setAdminSubItemsParent,
    setCloningItem,
    setFormScannerMode,
    setInlineCategoryName,
    setInlineNewCategoryMode,
    setItemForm,
    statusMessage,
  } = s;

  // Die Umrechnung (z. B. Flaschen pro Kiste) steht oben bei Getränken oder wenn schon eine gesetzt ist
  const showSubUnitInline = itemForm.unitProfile === 'beverage' || Boolean(itemForm.subUnit);
  const extras = [
    itemForm.location && 'Stellplatz',
    itemForm.expiryDate && 'Ablaufdatum',
    itemForm.parentItemId && 'in Kiste',
    itemForm.aliases.trim() && 'Suchbegriffe',
    itemForm.isReturnable && 'Leihgerät',
  ].filter(Boolean) as string[];

  return (
    <Modal
      isOpen={itemFormOpen}
      onClose={closeItemForm}
      maxWidth="2xl"
      title={editingItem ? `„${editingItem.name}“ bearbeiten` : 'Neuer Artikel'}
      subtitle={
        editingItem
          ? undefined
          : 'Pflichtfelder sind mit * markiert. Alles andere kannst du später ergänzen.'
      }
      footer={
        <>
          {editingItem && (
            <Button
              className="mr-auto"
              onClick={() => {
                setCloningItem(editingItem);
                closeItemForm();
              }}
            >
              <Copy className="w-4 h-4" aria-hidden="true" />
              Klonen
            </Button>
          )}
          <Button onClick={closeItemForm}>Abbrechen</Button>
          {!editingItem && (
            <Button type="submit" form={FORM_ID} data-next="1">
              Speichern & nächster
            </Button>
          )}
          <Button type="submit" form={FORM_ID} variant="primary">
            <Check className="w-4 h-4" aria-hidden="true" />
            {editingItem ? 'Änderungen speichern' : 'Artikel anlegen'}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={handleSaveItemForm} className="space-y-4">
        {statusMessage && !editingItem && (
          <div className="p-3 rounded-lg bg-accent-500/15 border border-ok text-sm text-ok">
            {statusMessage} Du kannst gleich den nächsten eingeben.
          </div>
        )}

        <div>
          <label className="block text-xs text-fg mb-1">Artikelname *</label>
          <input
            type="text"
            required
            autoFocus
            value={itemForm.name}
            onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
            placeholder="z. B. Pilsener Bier (0,5l) oder Gaffa-Tape"
            className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-fg">Art des Artikels</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {[
              {
                profile: 'beverage' as UnitProfile,
                label: 'Getränke',
                desc: 'Kiste & Flaschen',
                icon: '🍾',
              },
              {
                profile: 'spice_bulk' as UnitProfile,
                label: 'Küche & Gewürze',
                desc: 'Vorrat + Anbruch-Ampel',
                icon: '🧂',
              },
              {
                profile: 'piece' as UnitProfile,
                label: 'Stückgut / Technik',
                desc: 'Ganze Einheiten',
                icon: '📦',
              },
              {
                profile: 'consumable' as UnitProfile,
                label: 'Verbrauch',
                desc: 'Rolle / Packung',
                icon: '📄',
              },
            ].map(({ profile, label, desc, icon }) => {
              const active = itemForm.unitProfile === profile;
              return (
                <button
                  key={profile}
                  type="button"
                  onClick={() => {
                    if (profile === 'spice_bulk') {
                      setItemForm((prev) => ({
                        ...prev,
                        unitProfile: 'spice_bulk',
                        category: activeCategories.some((c) => c.id === 'spices_kitchen')
                          ? 'spices_kitchen'
                          : prev.category,
                        unit: prev.unit === 'Kiste' ? 'Dose' : prev.unit || 'Dose',
                        subUnit: '',
                        subUnitsPerUnit: '',
                        allowFractions: false,
                        openPackLevel: prev.openPackLevel || 'full',
                      }));
                    } else if (profile === 'beverage') {
                      setItemForm((prev) => ({
                        ...prev,
                        unitProfile: 'beverage',
                        category: activeCategories.some((c) => c.id === 'drinks_food')
                          ? 'drinks_food'
                          : prev.category,
                        unit: prev.unit === 'Dose' ? 'Kiste' : prev.unit || 'Kiste',
                        subUnit: prev.subUnit || 'Flasche',
                        subUnitsPerUnit: prev.subUnitsPerUnit || '20',
                        allowFractions: true,
                      }));
                    } else if (profile === 'piece') {
                      setItemForm((prev) => ({
                        ...prev,
                        unitProfile: 'piece',
                        category: activeCategories.some((c) => c.id === 'equipment')
                          ? 'equipment'
                          : prev.category,
                        unit: 'Stück',
                        subUnit: '',
                        subUnitsPerUnit: '',
                        allowFractions: false,
                        isReturnable: true,
                      }));
                    } else {
                      setItemForm((prev) => ({
                        ...prev,
                        unitProfile: 'consumable',
                        category: activeCategories.some((c) => c.id === 'consumables')
                          ? 'consumables'
                          : prev.category,
                        // Kisten-Angaben vom Artikel davor nicht übernehmen
                        unit: prev.unit === 'Kiste' || prev.unit === 'Dose' ? 'Packung' : prev.unit,
                        subUnit: '',
                        subUnitsPerUnit: '',
                        allowFractions: true,
                      }));
                    }
                  }}
                  className={`p-2 rounded-lg text-left border transition cursor-pointer flex flex-col gap-0.5 ${
                    active
                      ? 'bg-accent-500/20 border-accent-500 text-fg'
                      : 'bg-page border-line text-muted hover:text-fg hover:bg-raised'
                  }`}
                >
                  <span className="text-base">{icon}</span>
                  <span className="text-xs font-bold text-fg">{label}</span>
                  <span className="text-[10px] text-muted">{desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Füllstands-Ampel bei Gewürzen & Schüttgut */}
        {itemForm.unitProfile === 'spice_bulk' && (
          <div className="p-3 rounded-lg bg-page border border-no space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-no flex items-center gap-1.5">
                <span>🧂</span>
                <span>Anbruch-Füllstand der offenen Dose</span>
              </span>
              <span className="text-[10px] text-muted">Kein Gramm-Schätzen</span>
            </div>
            <p className="text-[11px] text-muted leading-snug">
              Der Vorratsbestand zählt geschlossene Originalpackungen. Wie voll ist die angebrochene
              Dose in der Küche aktuell?
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {(['full', 'half', 'low', 'empty'] as SpiceFillLevel[]).map((lvl) => {
                const cfg = SPICE_FILL_CONFIG[lvl];
                const isSel = itemForm.openPackLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setItemForm({ ...itemForm, openPackLevel: lvl })}
                    className={`py-1.5 px-1 rounded-lg text-[10px] font-bold border transition flex items-center justify-center gap-1 cursor-pointer ${
                      isSel
                        ? `${cfg.badgeClass} ring-1 ring-white/30`
                        : 'bg-panel border-line text-muted hover:text-fg'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${cfg.dotClass}`} />
                    <span>{cfg.short.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs text-fg">Kategorie</label>
              <button
                type="button"
                onClick={() => setInlineNewCategoryMode((prev) => !prev)}
                className="text-[11px] text-fg hover:underline cursor-pointer"
              >
                {inlineNewCategoryMode ? 'Aus Liste wählen' : '+ Neue Kategorie'}
              </button>
            </div>

            {inlineNewCategoryMode ? (
              <input
                type="text"
                required
                value={inlineCategoryName}
                onChange={(e) => setInlineCategoryName(e.target.value)}
                placeholder="Neue Kategorie eingeben..."
                className="w-full px-3 py-2 rounded-lg bg-page border border-accent-500 text-sm text-fg"
              />
            ) : (
              <select
                value={itemForm.category}
                onChange={(e) => {
                  const catId = e.target.value;
                  const catObj = activeCategories.find((c) => c.id === catId);
                  setItemForm({
                    ...itemForm,
                    category: catId,
                    isReturnable: Boolean(catObj?.defaultReturnable || catId === 'equipment'),
                  });
                }}
                className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
              >
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block text-xs text-fg mb-1">Einheit (z. B. Kiste, Rolle)</label>
            <input
              type="text"
              required
              value={itemForm.unit}
              onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })}
              placeholder="Kiste, Rolle, Stück..."
              className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
            />
          </div>
        </div>

        {showSubUnitInline && (
          <div className="p-3 rounded-lg bg-page border border-line space-y-2">
            <div className="text-xs font-semibold text-fg">
              Inhalt pro Einheit (z. B. 20 Flaschen pro Kiste)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-muted mb-1">
                  Untereinheit (z.B. Flasche)
                </label>
                <input
                  type="text"
                  value={itemForm.subUnit}
                  onChange={(e) => setItemForm({ ...itemForm, subUnit: e.target.value })}
                  placeholder="leer lassen falls keine"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-panel border border-control text-xs text-fg"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">
                  Anzahl pro {itemForm.unit || 'Haupteinheit'}
                </label>
                <input
                  type="number"
                  min="2"
                  value={itemForm.subUnitsPerUnit}
                  onChange={(e) => setItemForm({ ...itemForm, subUnitsPerUnit: e.target.value })}
                  placeholder="z. B. 20"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-panel border border-control text-xs text-fg"
                />
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-xs text-fg mb-1">Aktueller Bestand</label>
            <input
              type="text"
              value={itemForm.quantity}
              onChange={(e) => setItemForm({ ...itemForm, quantity: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
            />
          </div>
          <div>
            <label className="block text-xs text-fg mb-1">Mindestbestand</label>
            <input
              type="text"
              value={itemForm.minStock}
              onChange={(e) => setItemForm({ ...itemForm, minStock: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
            />
          </div>
          <div>
            <label className="block text-xs text-fg mb-1">Sollbestand</label>
            <input
              type="text"
              value={itemForm.targetStock}
              onChange={(e) => setItemForm({ ...itemForm, targetStock: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
            />
          </div>
        </div>

        <details
          className="group rounded-lg border border-line bg-page"
          open={Boolean(editingItem && extras.length > 0)}
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-sm font-semibold text-fg">
            <span>
              Weitere Angaben
              <span className="ml-2 font-normal text-muted">
                {extras.length > 0
                  ? extras.join(', ')
                  : 'Stellplatz, Ablaufdatum, Kiste, Suchbegriffe, Leihgerät'}
              </span>
            </span>
            <ChevronDown
              className="w-4 h-4 shrink-0 text-muted transition group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="space-y-4 border-t border-line p-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <div className="flex items-center justify-between mb-1 gap-1">
                  <label className="text-xs text-fg">Stellplatz / Lagerort</label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFormScannerMode('camera')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-fg hover:text-fg cursor-pointer"
                      title="QR-Code am Regal scannen"
                    >
                      <QrCode className="w-3 h-3" />
                      <span>QR scannen</span>
                    </button>
                    <span className="text-muted">•</span>
                    <button
                      type="button"
                      onClick={() => setFormScannerMode('picker')}
                      className="text-[11px] font-semibold text-fg hover:text-fg hover:underline cursor-pointer"
                      title="Regal (GER, TMR, TSR, MR), Ebene (0–3) & Platz wählen"
                    >
                      Platz wählen
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={itemForm.location}
                  onChange={(e) => setItemForm({ ...itemForm, location: e.target.value })}
                  placeholder="QR scannen / Platz wählen (z. B. GER-E0-P01)..."
                  className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-fg">Ablaufdatum / MHD (optional)</label>
                  {itemForm.expiryDate && (
                    <button
                      type="button"
                      onClick={() => setItemForm({ ...itemForm, expiryDate: '' })}
                      className="text-[11px] text-no hover:underline cursor-pointer"
                    >
                      Datum entfernen
                    </button>
                  )}
                </div>
                <input
                  type="date"
                  value={itemForm.expiryDate}
                  onChange={(e) => setItemForm({ ...itemForm, expiryDate: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
                />
              </div>
            </div>

            {!showSubUnitInline && (
              <div className="p-3 rounded-lg bg-page border border-line space-y-2">
                <div className="text-xs font-semibold text-fg">
                  Inhalt pro Einheit (z. B. 20 Flaschen pro Kiste)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-muted mb-1">
                      Untereinheit (z.B. Flasche)
                    </label>
                    <input
                      type="text"
                      value={itemForm.subUnit}
                      onChange={(e) => setItemForm({ ...itemForm, subUnit: e.target.value })}
                      placeholder="leer lassen falls keine"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-panel border border-control text-xs text-fg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted mb-1">
                      Anzahl pro {itemForm.unit || 'Haupteinheit'}
                    </label>
                    <input
                      type="number"
                      min="2"
                      value={itemForm.subUnitsPerUnit}
                      onChange={(e) =>
                        setItemForm({ ...itemForm, subUnitsPerUnit: e.target.value })
                      }
                      placeholder="z. B. 20"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-panel border border-control text-xs text-fg"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Optional: Ist dieser Artikel ein Unterartikel in einer Kiste / einem Überartikel? */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-fg flex items-center gap-1.5">
                  <Box className="w-3.5 h-3.5 text-warn" />
                  <span>Liegt als Unterartikel in Kiste / Überartikel (optional)</span>
                </label>
                {editingItem && (
                  <button
                    type="button"
                    onClick={() => {
                      closeItemForm();
                      setAdminSubItemsParent(editingItem);
                    }}
                    className="text-[11px] font-semibold text-warn hover:underline cursor-pointer"
                  >
                    + Unterartikel in „{editingItem.name}“ verwalten
                  </button>
                )}
              </div>
              <select
                value={itemForm.parentItemId}
                onChange={(e) => {
                  const pid = e.target.value;
                  const parentObj = items.find((i) => i.id === pid);
                  setItemForm((prev) => ({
                    ...prev,
                    parentItemId: pid,
                    location: parentObj?.location || prev.location,
                  }));
                }}
                className="w-full px-3 py-2 rounded-lg bg-page border border-control text-xs sm:text-sm text-fg"
              >
                <option value="">
                  — Eigenständiger Artikel / Eigene Kiste (kein Überartikel) —
                </option>
                {items
                  .filter((i) => (!editingItem || i.id !== editingItem.id) && !i.parentItemId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      In Kiste: {p.name}
                      {p.location ? ` (${p.location})` : ''}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-fg mb-1">
                Suchbegriffe / Synonyme für Textblock-Erkennung (kommagetrennt)
              </label>
              <input
                type="text"
                value={itemForm.aliases}
                onChange={(e) => setItemForm({ ...itemForm, aliases: e.target.value })}
                placeholder="z. B. gaffa, panzertape, klebeband"
                className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
              />
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-xs text-fg cursor-pointer">
                <input
                  type="checkbox"
                  checked={itemForm.allowFractions}
                  onChange={(e) => setItemForm({ ...itemForm, allowFractions: e.target.checked })}
                  className="rounded accent-accent-500"
                />
                <span>Angebrochene Einheiten erlauben (z. B. halbe Rolle / +½ Button)</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-fg cursor-pointer">
                <input
                  type="checkbox"
                  checked={itemForm.isReturnable}
                  onChange={(e) => setItemForm({ ...itemForm, isReturnable: e.target.checked })}
                  className="rounded accent-accent-500"
                />
                <span>
                  Leihgerät / Inventar mit Rückgabepflicht (wird nach Event zurückerwartet)
                </span>
              </label>
            </div>
          </div>
        </details>
      </form>
    </Modal>
  );
};
