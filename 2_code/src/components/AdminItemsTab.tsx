import React from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  Check,
  Copy,
  QrCode,
  FolderPlus,
  Tag,
  AlertTriangle,
  Calendar,
  Clock,
  Box,
} from 'lucide-react';
import { SpiceFillLevel, UnitProfile } from '../types';
import {
  formatExpiryDate,
  formatStockDisplay,
  getDaysUntilExpiry,
  getExpiryStatus,
  SPICE_FILL_CONFIG,
} from '../utils/units';
import type { AdminState } from './AdminView.state';

/** Admin-Bereich „items“, aus AdminView.tsx herausgelöst. */
export const AdminItemsTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const {
    activeCategories,
    adminItemFilter,
    adminItemSearch,
    editingItem,
    handleCreateCategory,
    handleDeleteCategory,
    handleSaveItemForm,
    inlineCategoryName,
    inlineNewCategoryMode,
    itemForm,
    items,
    newCategoryName,
    newCategoryReturnable,
    newCategoryShort,
    onDeleteItem,
    resetItemForm,
    setAdminItemFilter,
    setAdminItemSearch,
    setAdminQuickSpotItem,
    setAdminSubItemsParent,
    setCloningItem,
    setFormScannerMode,
    setInlineCategoryName,
    setInlineNewCategoryMode,
    setItemForm,
    setNewCategoryName,
    setNewCategoryReturnable,
    setNewCategoryShort,
    startEditItem,
  } = s;

  return (
    <div className="space-y-5 no-print">
      {/* KATEGORIEN-VERWALTUNG OBEN */}
      <div className="bg-panel border border-line rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-fg text-base flex items-center gap-2">
              <FolderPlus className="w-5 h-5 text-fg" />
              <span>Kategorien verwalten ({activeCategories.length})</span>
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Lege eigene Kategorien für euren Vereinskeller an (z. B. „Deko & Festzelt“,
              „Putzkammer“, „Jugendabteilung“). Diese erscheinen sofort als Filter in der
              Klick-Liste.
            </p>
          </div>
        </div>

        {/* Vorhandene Kategorien als Chips */}
        <div className="flex flex-wrap gap-2">
          {activeCategories.map((cat) => {
            const count = items.filter((i) => i.category === cat.id).length;
            return (
              <div
                key={cat.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-page border border-line text-xs"
              >
                <Tag className="w-3.5 h-3.5 text-fg" />
                <span className="font-semibold text-fg">{cat.label}</span>
                <span className="text-muted">({count} Artikel)</span>
                {cat.defaultReturnable && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-accent-500/15 text-fg">
                    Leihgeräte
                  </span>
                )}
                {count === 0 && activeCategories.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat.id)}
                    className="text-muted hover:text-no ml-1 cursor-pointer"
                    title="Leere Kategorie löschen"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Formular: Neue Kategorie anlegen */}
        <form
          onSubmit={handleCreateCategory}
          className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5 pt-2 border-t border-line"
        >
          <div className="flex-1">
            <label className="block text-xs text-fg mb-1">Name der neuen Kategorie *</label>
            <input
              type="text"
              required
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="z. B. Deko & Partybedarf, Grillzubehör, Reinigung..."
              className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
            />
          </div>

          <div className="sm:w-44">
            <label className="block text-xs text-fg mb-1">Kurzname für Tab (optional)</label>
            <input
              type="text"
              value={newCategoryShort}
              onChange={(e) => setNewCategoryShort(e.target.value)}
              placeholder="z. B. Deko & Party"
              className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
            />
          </div>

          <label className="flex items-center gap-2 px-3 py-2 rounded-lg bg-page border border-line text-xs text-fg cursor-pointer h-[38px]">
            <input
              type="checkbox"
              checked={newCategoryReturnable}
              onChange={(e) => setNewCategoryReturnable(e.target.checked)}
              className="rounded accent-accent-500"
            />
            <span>Leihgeräte (Rückgabe)</span>
          </label>

          <button
            type="submit"
            className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-xs sm:text-sm h-[38px] cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Kategorie anlegen</span>
          </button>
        </form>
      </div>

      {/* ARTIKEL-FORMULAR & ARTIKELLISTE UNTEN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Formular links */}
        <form
          onSubmit={handleSaveItemForm}
          className="lg:col-span-5 bg-panel border border-line rounded-lg p-4 sm:p-5 space-y-3.5 self-start"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-fg text-base">
              {editingItem ? `Artikel bearbeiten` : 'Neuen Artikel anlegen'}
            </h3>
            {editingItem && (
              <button
                type="button"
                onClick={() => resetItemForm()}
                className="text-xs text-muted hover:text-fg underline cursor-pointer"
              >
                Abbrechen / Neu
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs text-fg mb-1">Artikelname *</label>
            <input
              type="text"
              required
              value={itemForm.name}
              onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
              placeholder="z. B. Pilsener Bier (0,5l) oder Gaffa-Tape"
              className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg"
            />
          </div>

          {/* Einheitsprofil (Lösung 3: Gewürze vs. Getränke vs. Stückgut) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-fg">
              Einheitsprofil & Zählweise
            </label>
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
                Der Vorratsbestand zählt geschlossene Originalpackungen. Wie voll ist die
                angebrochene Dose in der Küche aktuell?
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
              <label className="block text-xs text-fg mb-1">Haupteinheit (z.B. Kiste, Rolle)</label>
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

          {/* Optionale Untereinheit für Kisten/Gebinde */}
          <div className="p-3 rounded-lg bg-page border border-line space-y-2">
            <div className="text-xs font-semibold text-fg">
              Optional: Gebinde / Einzelflaschen-Umrechnung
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
                  onClick={() => setAdminSubItemsParent(editingItem)}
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
              <option value="">— Eigenständiger Artikel / Eigene Kiste (kein Überartikel) —</option>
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
              <span>Leihgerät / Inventar mit Rückgabepflicht (wird nach Event zurückerwartet)</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-sm cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>{editingItem ? 'Änderungen speichern' : 'Artikel im Keller anlegen'}</span>
            </button>
            {editingItem && (
              <button
                type="button"
                onClick={() => setCloningItem(editingItem)}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-lg bg-raised hover:bg-raised text-fg font-semibold text-xs cursor-pointer border border-control shrink-0"
                title="Diesen Artikel als Vorlage klonen"
              >
                <Copy className="w-4 h-4" />
                <span>Klonen</span>
              </button>
            )}
          </div>
        </form>

        {/* Artikelliste rechts */}
        <div className="lg:col-span-7 bg-panel border border-line rounded-lg p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-bold text-fg text-base">Vorhandene Artikel ({items.length})</h3>
            <div className="flex items-center gap-1.5 flex-wrap">
              {items.some((i) => getExpiryStatus(i.expiryDate) === 'expired') && (
                <button
                  type="button"
                  onClick={() =>
                    setAdminItemFilter((prev) => (prev === 'expired' ? 'all' : 'expired'))
                  }
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full cursor-pointer transition ${
                    adminItemFilter === 'expired'
                      ? 'bg-no text-on-accent'
                      : 'bg-no/20 text-no border border-no hover:bg-no/30'
                  }`}
                >
                  <AlertTriangle className="w-3 h-3" />
                  <span>
                    {items.filter((i) => getExpiryStatus(i.expiryDate) === 'expired').length}{' '}
                    abgelaufen
                  </span>
                </button>
              )}
              {items.some((i) => getExpiryStatus(i.expiryDate) === 'warning') && (
                <button
                  type="button"
                  onClick={() =>
                    setAdminItemFilter((prev) => (prev === 'warning' ? 'all' : 'warning'))
                  }
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full cursor-pointer transition ${
                    adminItemFilter === 'warning'
                      ? 'bg-warn text-on-accent'
                      : 'bg-warn/20 text-warn border border-warn hover:bg-warn/30'
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  <span>
                    {items.filter((i) => getExpiryStatus(i.expiryDate) === 'warning').length} bald
                    fällig
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Schnelle Artikelsuche */}
          <div className="relative">
            <input
              type="text"
              value={adminItemSearch}
              onChange={(e) => setAdminItemSearch(e.target.value)}
              placeholder="Artikel nach Name, Ort oder MHD filtern..."
              className="w-full pl-3 pr-8 py-1.5 rounded-lg bg-page border border-control text-xs text-fg placeholder-muted focus:outline-none focus:border-fg"
            />
            {adminItemSearch && (
              <button
                type="button"
                onClick={() => setAdminItemSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted hover:text-fg"
              >
                ✕
              </button>
            )}
          </div>

          <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
            {items
              .filter((item) => {
                if (
                  adminItemFilter === 'expired' &&
                  getExpiryStatus(item.expiryDate) !== 'expired'
                ) {
                  return false;
                }
                if (
                  adminItemFilter === 'warning' &&
                  getExpiryStatus(item.expiryDate) !== 'warning'
                ) {
                  return false;
                }
                if (adminItemSearch.trim()) {
                  const q = adminItemSearch.toLowerCase();
                  const matchName = item.name.toLowerCase().includes(q);
                  const matchLoc = (item.location || '').toLowerCase().includes(q);
                  const matchAlias = item.aliases.some((a) => a.toLowerCase().includes(q));
                  const matchExp = item.expiryDate
                    ? item.expiryDate.includes(q) || formatExpiryDate(item.expiryDate).includes(q)
                    : false;
                  return matchName || matchLoc || matchAlias || matchExp;
                }
                return true;
              })
              .map((item) => {
                const catObj = activeCategories.find((c) => c.id === item.category);
                const subItemsCount = items.filter((s) => s.parentItemId === item.id).length;
                const parentObj = item.parentItemId
                  ? items.find((p) => p.id === item.parentItemId)
                  : undefined;
                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg bg-page border border-line flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-fg truncate">
                          {parentObj ? `↳ ${item.name}` : item.name}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-raised text-fg border border-control">
                          {catObj?.shortLabel ||
                            catObj?.label ||
                            item.categoryLabel ||
                            item.category}
                        </span>
                        {subItemsCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setAdminSubItemsParent(item)}
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-warn/20 hover:bg-warn/30 text-warn border border-warn cursor-pointer"
                            title="Unterartikel in dieser Kiste anzeigen / bearbeiten"
                          >
                            <Box className="w-3 h-3 text-warn" />
                            <span>Kiste ({subItemsCount} Unterartikel)</span>
                          </button>
                        )}
                        {parentObj && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-warn/10 text-warn border border-warn">
                            <Box className="w-3 h-3 text-warn" />
                            <span>In: {parentObj.name}</span>
                          </span>
                        )}
                        {item.expiryDate &&
                          (() => {
                            const status = getExpiryStatus(item.expiryDate);
                            const formatted = formatExpiryDate(item.expiryDate);
                            const days = getDaysUntilExpiry(item.expiryDate);
                            if (status === 'expired') {
                              return (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-no/20 text-no border border-no">
                                  <AlertTriangle className="w-3 h-3 text-no shrink-0" />
                                  MHD abgelaufen ({formatted})
                                </span>
                              );
                            }
                            if (status === 'warning') {
                              return (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-warn/20 text-warn border border-warn">
                                  <Clock className="w-3 h-3 text-warn shrink-0" />
                                  MHD{' '}
                                  {days === 0 ? 'heute' : days === 1 ? 'morgen' : `in ${days} T.`} (
                                  {formatted})
                                </span>
                              );
                            }
                            return (
                              <span className="inline-flex items-center gap-1 text-[10px] text-fg px-2 py-0.5 rounded-full bg-panel border border-control">
                                <Calendar className="w-3 h-3 text-muted shrink-0" />
                                MHD: {formatted}
                              </span>
                            );
                          })()}
                      </div>
                      <div className="text-xs text-muted mt-0.5">
                        Bestand:{' '}
                        <strong className="text-ok">{formatStockDisplay(item).primaryText}</strong>{' '}
                        • Min: {item.minStock} {item.unit}
                        {item.location ? ` • Ort: ${item.location}` : ''}
                        {item.aliases.length > 0
                          ? ` • Begriffe: ${item.aliases.slice(0, 3).join(', ')}`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setAdminSubItemsParent(item)}
                        className="p-2 rounded-lg bg-raised hover:bg-raised text-warn cursor-pointer"
                        title="Unterartikel / Kisten-Inhalt verwalten (z. B. 15 Artikel in dieser Kiste)"
                      >
                        <Box className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminQuickSpotItem(item)}
                        className="p-2 rounded-lg bg-raised hover:bg-raised text-ok cursor-pointer"
                        title="Stellplatz per QR-Scan oder Regal-Auswahl zuweisen"
                      >
                        <QrCode className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCloningItem(item)}
                        className="p-2 rounded-lg bg-raised hover:bg-raised text-fg hover:text-fg cursor-pointer"
                        title="Artikel klonen (Bestätigungsfenster öffnen, inkl. Unterartikel)"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditItem(item)}
                        className="p-2 rounded-lg bg-raised hover:bg-raised text-fg cursor-pointer"
                        title="Bearbeiten"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Artikel „${item.name}“ wirklich löschen?`)) {
                            onDeleteItem(item.id);
                          }
                        }}
                        className="p-2 rounded-lg bg-raised hover:bg-no/20 text-muted hover:text-no cursor-pointer"
                        title="Löschen"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
};
