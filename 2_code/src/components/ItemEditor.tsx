import React, { useEffect, useState } from 'react';
import { Box, Check, ChevronDown, Copy, Plus, QrCode, Trash2, X } from 'lucide-react';
import type { CategoryInfo, InventoryItem, SpiceFillLevel } from '../types';
import { describePreset } from '../logic/categories';
import {
  applyCategory,
  buildItemsFromDraft,
  checkDraft,
  DraftResult,
  draftFromItem,
  DrinkRow,
  emptyDraft,
  emptyDrinkRow,
  isDrinkDraft,
  ItemDraft,
  litersOfRow,
} from '../logic/itemDraft';
import { formatLiters } from '../logic/stock';
import { formatExpiryDate, SPICE_FILL_CONFIG } from '../utils/units';
import { QrScannerModal } from './QrScannerModal';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';

const inputClass =
  'w-full min-h-11 px-3 py-2 rounded-lg bg-page border border-control text-base text-fg placeholder:text-muted focus:border-fg focus:outline-none';
const labelClass = 'block text-xs font-semibold text-muted mb-1';

interface ItemFormFieldsProps {
  draft: ItemDraft;
  setDraft: React.Dispatch<React.SetStateAction<ItemDraft>>;
  categories: CategoryInfo[];
  items: InventoryItem[];
  /** Flaschengrößen dürfen nur Admins wieder entfernen (das löscht den Artikel) */
  canRemoveExistingRows?: boolean;
  /** Name-Feld bekommt den Fokus */
  autoFocus?: boolean;
  /** Zweispaltig ab großen Bildschirmen */
  twoColumns?: boolean;
}

/** Die Felder für einen Artikel. Wird im Fenster „Neuer Artikel“ und in Kisten verwendet. */
export const ItemFormFields: React.FC<ItemFormFieldsProps> = ({
  draft,
  setDraft,
  categories,
  items,
  canRemoveExistingRows = false,
  autoFocus = false,
  twoColumns = true,
}) => {
  const [scanner, setScanner] = useState<'camera' | 'picker' | null>(null);
  const drink = isDrinkDraft(draft);
  const cat = categories.find((c) => c.id === draft.category);
  // Nur von der Kategorie abhängig: Würde das Feld beim Eintippen des Datums den Platz wechseln, wäre
  // der Cursor weg und die Eingabe abgebrochen
  const showExpiryInline = drink || Boolean(cat?.requiresExpiryDate);
  const isSubItem = Boolean(draft.parentItemId);
  const set = (patch: Partial<ItemDraft>) => setDraft((prev) => ({ ...prev, ...patch }));

  function setRow(index: number, patch: Partial<DrinkRow>) {
    setDraft((prev) => ({
      ...prev,
      drinkRows: prev.drinkRows.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    }));
  }

  const totalBottles = draft.drinkRows.reduce(
    (sum, r) => sum + (Number(r.bottles.replace(',', '.')) || 0),
    0,
  );
  const totalLiters = draft.drinkRows.reduce((sum, r) => sum + litersOfRow(r), 0);

  const expiryField = (
    <div>
      <div className="flex items-center justify-between">
        <label className={labelClass} htmlFor="item-expiry">
          MHD / Ablaufdatum{cat?.requiresExpiryDate ? '' : ' (optional)'}
        </label>
        {draft.expiryDate && (
          <button
            type="button"
            onClick={() => set({ expiryDate: '' })}
            className="text-xs text-no hover:underline cursor-pointer mb-1"
          >
            entfernen
          </button>
        )}
      </div>
      <input
        id="item-expiry"
        type="date"
        value={draft.expiryDate}
        onChange={(e) => set({ expiryDate: e.target.value })}
        className={`${inputClass} [color-scheme:dark]`}
      />
    </div>
  );

  const left = (
    <div className="space-y-4 min-w-0">
      <div>
        <label className={labelClass} htmlFor="item-name">
          Name *
        </label>
        <input
          id="item-name"
          type="text"
          required
          autoFocus={autoFocus}
          value={draft.name}
          onChange={(e) => set({ name: e.target.value })}
          placeholder={drink ? 'z. B. Cola (ohne Flaschengröße)' : 'z. B. Gaffa-Tape'}
          className={inputClass}
        />
      </div>

      <fieldset>
        <legend className={labelClass}>Kategorie (setzt alle Voreinstellungen)</legend>
        <div className="grid grid-cols-2 gap-2">
          {categories.map((c) => {
            const active = c.id === draft.category;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={active}
                onClick={() => setDraft((prev) => applyCategory(prev, c))}
                className={`min-h-14 rounded-lg border px-3 py-2 text-left transition cursor-pointer ${
                  active
                    ? 'border-accent-500 bg-accent-500/20'
                    : 'border-line bg-page hover:border-control'
                }`}
              >
                <span className="block text-sm font-bold text-fg">{c.shortLabel || c.label}</span>
                <span className="block text-[11px] text-muted mt-0.5">{describePreset(c)}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div>
        <label className={labelClass} htmlFor="item-location">
          Stellplatz{isSubItem ? ' (wie die Kiste)' : ''}
        </label>
        <div className="flex gap-2">
          <input
            id="item-location"
            type="text"
            value={draft.location}
            onChange={(e) => set({ location: e.target.value })}
            placeholder="z. B. GER-E0-P01"
            className={inputClass}
          />
          <button
            type="button"
            onClick={() => setScanner('camera')}
            className="min-h-11 min-w-11 flex items-center justify-center rounded-lg border border-control text-fg hover:bg-raised cursor-pointer"
            aria-label="Stellplatz-QR scannen"
          >
            <QrCode className="w-5 h-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setScanner('picker')}
            className="min-h-11 px-3 rounded-lg border border-control text-sm font-semibold text-fg hover:bg-raised cursor-pointer whitespace-nowrap"
          >
            Platz wählen
          </button>
        </div>
      </div>

      {!drink && !isSubItem && (
        <label className="flex items-center justify-between gap-3 rounded-lg border border-line p-3 cursor-pointer">
          <span>
            <span className="flex items-center gap-1.5 text-sm font-bold text-fg">
              <Box className="w-4 h-4 text-warn" aria-hidden="true" />
              Ist eine Kiste / ein Behälter
            </span>
            <span className="block text-xs text-muted mt-0.5">
              Unterartikel legt man dann direkt in der Kiste an.
            </span>
          </span>
          <input
            type="checkbox"
            checked={draft.isContainer}
            onChange={(e) => set({ isContainer: e.target.checked })}
            className="h-5 w-5 accent-accent-500"
          />
        </label>
      )}
    </div>
  );

  const right = (
    <div className="space-y-4 min-w-0">
      {drink ? (
        <div className="space-y-2">
          <span className={labelClass}>Bestand nach Flaschengröße</span>
          {draft.drinkRows.map((row, index) => (
            <div key={row.itemId || `new-${index}`} className="space-y-1.5">
              <div className="grid grid-cols-[1fr_auto_1fr_auto_auto] items-center gap-2">
                <input
                  inputMode="decimal"
                  value={row.bottles}
                  onChange={(e) => setRow(index, { bottles: e.target.value })}
                  placeholder="0"
                  aria-label="Anzahl Flaschen"
                  className={inputClass}
                />
                <span className="text-sm text-muted">Fl. à</span>
                <input
                  inputMode="decimal"
                  value={row.liters}
                  onChange={(e) => setRow(index, { liters: e.target.value })}
                  placeholder="1,5"
                  aria-label="Liter pro Flasche"
                  className={inputClass}
                />
                <span className="text-sm text-muted">L</span>
                {draft.drinkRows.length > 1 && (!row.itemId || canRemoveExistingRows) ? (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        drinkRows: prev.drinkRows.filter((_, i) => i !== index),
                      }))
                    }
                    className="min-h-11 min-w-11 flex items-center justify-center rounded-lg border border-control text-fg hover:bg-raised cursor-pointer"
                    aria-label="Flaschengröße entfernen"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <span className="min-w-11" />
                )}
              </div>
              {row.crateUnit ? (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-muted">Gebinde:</span>
                  <select
                    value={row.crateUnit}
                    onChange={(e) => setRow(index, { crateUnit: e.target.value })}
                    aria-label="Gebinde"
                    className="min-h-10 rounded-lg bg-page border border-control px-2 text-sm text-fg"
                  >
                    <option value="Kiste">Kiste</option>
                    <option value="Palette">Palette</option>
                  </select>
                  <span className="text-muted">à</span>
                  <input
                    inputMode="numeric"
                    value={row.perCrate}
                    onChange={(e) => setRow(index, { perCrate: e.target.value })}
                    placeholder="6"
                    aria-label="Flaschen pro Gebinde"
                    className="min-h-10 w-16 rounded-lg bg-page border border-control px-2 text-sm text-fg"
                  />
                  <span className="text-muted">Flaschen</span>
                  <button
                    type="button"
                    onClick={() => setRow(index, { crateUnit: '', perCrate: '' })}
                    className="text-xs font-semibold text-muted hover:text-fg cursor-pointer"
                  >
                    ohne Gebinde
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setRow(index, { crateUnit: 'Kiste' })}
                  className="text-xs font-semibold text-muted hover:text-fg cursor-pointer"
                >
                  + Gebinde (Kiste/Palette, optional)
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              setDraft((prev) => ({ ...prev, drinkRows: [...prev.drinkRows, emptyDrinkRow()] }))
            }
            className="w-full min-h-11 flex items-center justify-center gap-2 rounded-lg border border-dashed border-control text-sm font-semibold text-fg hover:bg-raised cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Weitere Flaschengröße
          </button>
          <div className="flex justify-between text-sm pt-1">
            <span className="text-muted">Gesamt</span>
            <strong className="text-fg">
              {totalBottles.toLocaleString('de-DE')} Flaschen · {formatLiters(totalLiters)}
            </strong>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className={labelClass} htmlFor="item-qty">
              Bestand
            </label>
            <input
              id="item-qty"
              inputMode="decimal"
              value={draft.quantity}
              onChange={(e) => set({ quantity: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="item-unit">
              Einheit
            </label>
            <input
              id="item-unit"
              type="text"
              value={draft.unit}
              onChange={(e) => set({ unit: e.target.value })}
              placeholder="Stück"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="item-min">
              Mindestbestand
            </label>
            {draft.isReturnable ? (
              <p className="min-h-11 flex items-center text-xs text-muted">= Bestand (Leihgerät)</p>
            ) : (
              <input
                id="item-min"
                inputMode="decimal"
                value={draft.minStock}
                onChange={(e) => set({ minStock: e.target.value })}
                className={inputClass}
              />
            )}
          </div>
        </div>
      )}

      {drink ? (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelClass} htmlFor="item-minliters">
              Mindestbestand (Liter)
            </label>
            <input
              id="item-minliters"
              inputMode="decimal"
              value={draft.minLiters}
              onChange={(e) => set({ minLiters: e.target.value })}
              placeholder="z. B. 10"
              className={inputClass}
            />
          </div>
          {expiryField}
        </div>
      ) : (
        showExpiryInline && expiryField
      )}

      {draft.unitProfile === 'spice_bulk' && !drink && (
        <div className="space-y-1.5">
          <span className={labelClass}>Füllstand der angebrochenen Packung</span>
          <div className="grid grid-cols-4 gap-1.5">
            {(['full', 'half', 'low', 'empty'] as SpiceFillLevel[]).map((lvl) => {
              const cfg = SPICE_FILL_CONFIG[lvl];
              const isSel = draft.openPackLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  aria-pressed={isSel}
                  onClick={() => set({ openPackLevel: lvl })}
                  className={`min-h-10 rounded-lg text-xs font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                    isSel ? cfg.badgeClass : 'bg-panel border-line text-muted hover:text-fg'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${cfg.dotClass}`} />
                  {cfg.short.split(' ')[0]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <details className="group rounded-lg border border-line bg-page">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-sm font-semibold text-fg">
          <span>
            Weitere Angaben
            <span className="ml-2 font-normal text-muted">
              {drink ? 'Suchbegriffe' : 'Untereinheit, Teilmengen, Leihgerät, Suchbegriffe'}
              {!showExpiryInline &&
                (draft.expiryDate ? `, MHD ${formatExpiryDate(draft.expiryDate)}` : ', MHD')}
            </span>
          </span>
          <ChevronDown
            className="w-4 h-4 shrink-0 text-muted transition group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="space-y-3 border-t border-line p-3">
          {!drink && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelClass} htmlFor="item-subunit">
                  Untereinheit (optional)
                </label>
                <input
                  id="item-subunit"
                  type="text"
                  value={draft.subUnit}
                  onChange={(e) => set({ subUnit: e.target.value })}
                  placeholder="z. B. Karte"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="item-subcount">
                  Anzahl pro {draft.unit || 'Einheit'}
                </label>
                <input
                  id="item-subcount"
                  inputMode="numeric"
                  value={draft.subUnitsPerUnit}
                  onChange={(e) => set({ subUnitsPerUnit: e.target.value })}
                  placeholder="z. B. 100"
                  className={inputClass}
                />
              </div>
            </div>
          )}
          {!drink && !showExpiryInline && expiryField}
          <div>
            <label className={labelClass} htmlFor="item-aliases">
              Suchbegriffe / Synonyme (mit Komma getrennt)
            </label>
            <input
              id="item-aliases"
              type="text"
              value={draft.aliases}
              onChange={(e) => set({ aliases: e.target.value })}
              placeholder="z. B. gaffa, panzertape"
              className={inputClass}
            />
          </div>
          {!drink && (
            <>
              <label className="flex items-center gap-2 text-sm text-fg cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.allowFractions}
                  onChange={(e) => set({ allowFractions: e.target.checked })}
                  className="h-4 w-4 accent-accent-500"
                />
                Teilmengen erlauben (z. B. halbe Rolle)
              </label>
              <label className="flex items-center gap-2 text-sm text-fg cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.isReturnable}
                  onChange={(e) => set({ isReturnable: e.target.checked })}
                  className="h-4 w-4 accent-accent-500"
                />
                Leihgerät (wird nach dem Event zurückgebracht)
              </label>
            </>
          )}
        </div>
      </details>
    </div>
  );

  return (
    <>
      <div className={twoColumns ? 'grid grid-cols-1 lg:grid-cols-2 gap-5' : 'space-y-4'}>
        {left}
        {right}
      </div>
      <QrScannerModal
        isOpen={scanner !== null}
        onClose={() => setScanner(null)}
        items={items}
        initialMode={scanner || 'camera'}
        title="Stellplatz wählen"
        subtitle="Scanne den QR-Code am Regal oder wähle Regal, Ebene und Platz."
        currentLocationText={draft.location}
        onSelectLocation={(spot) => {
          set({ location: spot.fullDisplayLabel });
          setScanner(null);
        }}
        onClearLocation={() => {
          set({ location: '' });
          setScanner(null);
        }}
      />
    </>
  );
};

let idCounter = 0;
export function newItemId(): string {
  idCounter += 1;
  return `item-${Date.now()}-${idCounter}`;
}

interface ItemEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: InventoryItem[];
  categories: CategoryInfo[];
  /** Bearbeiten. Fehlt er, wird ein neuer Artikel angelegt. */
  editingItem?: InventoryItem | null;
  /** Vorschlag für Name und Kategorie bei neuen Artikeln (z. B. aus der Suche) */
  initialName?: string;
  initialCategory?: string;
  /** Speichert die Artikel und löscht entfernte Flaschengrößen */
  onSave: (result: DraftResult) => void;
  /** Nur Admins: Flaschengrößen entfernen, Artikel klonen */
  isAdmin?: boolean;
  onClone?: (item: InventoryItem) => void;
  onDelete?: (item: InventoryItem) => void;
  /** Kiste öffnen, um den Inhalt zu verwalten */
  onOpenContainer?: (item: InventoryItem) => void;
}

/** Fenster „Neuer Artikel“ / „Artikel bearbeiten“ */
export const ItemEditorModal: React.FC<ItemEditorModalProps> = ({
  isOpen,
  onClose,
  items,
  categories,
  editingItem,
  initialName,
  initialCategory,
  onSave,
  isAdmin = false,
  onClone,
  onDelete,
  onOpenContainer,
}) => {
  const [draft, setDraft] = useState<ItemDraft>(() => emptyDraft(categories[0]));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  // Beim Öffnen den Entwurf neu aufsetzen
  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSaved(null);
    if (editingItem) {
      setDraft(draftFromItem(editingItem, items, categories));
    } else {
      const cat = categories.find((c) => c.id === initialCategory) || categories[0];
      setDraft({ ...emptyDraft(cat), name: initialName || '' });
    }
    // Nur beim Öffnen, nicht bei jeder Bestandsänderung
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingItem?.id]);

  function save(keepOpen: boolean) {
    const check = checkDraft(draft);
    if (!check.ok) {
      setError(check.message || 'Bitte die Angaben prüfen.');
      return;
    }
    const result = buildItemsFromDraft(draft, {
      original: editingItem || null,
      items,
      categories,
      now: new Date().toISOString(),
      newId: newItemId,
    });
    onSave(result);
    setError(null);
    if (keepOpen) {
      setSaved(`„${draft.name.trim()}“ wurde angelegt. Du kannst gleich den nächsten eingeben.`);
      const cat = categories.find((c) => c.id === draft.category);
      setDraft({ ...emptyDraft(cat), location: draft.location });
    } else {
      onClose();
    }
  }

  const formId = 'item-editor-form';
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="4xl"
      title={editingItem ? `„${draft.name || editingItem.name}“ bearbeiten` : 'Neuer Artikel'}
      footer={
        <>
          {editingItem && isAdmin && onClone && (
            <Button className="mr-auto" onClick={() => onClone(editingItem)}>
              <Copy className="w-4 h-4" aria-hidden="true" />
              Klonen
            </Button>
          )}
          {editingItem && isAdmin && onDelete && (
            <Button onClick={() => onDelete(editingItem)}>
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Löschen
            </Button>
          )}
          <Button onClick={onClose}>Abbrechen</Button>
          {!editingItem && (
            <Button onClick={() => save(true)} type="button">
              Speichern & nächster
            </Button>
          )}
          <Button type="submit" form={formId} variant="primary">
            <Check className="w-4 h-4" aria-hidden="true" />
            {editingItem ? 'Änderungen speichern' : 'Artikel anlegen'}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
        className="space-y-4"
      >
        {saved && (
          <div role="status" className="rounded-lg border border-ok px-3 py-2.5 text-sm text-ok">
            {saved}
          </div>
        )}
        {error && (
          <div role="alert" className="rounded-lg border border-no px-3 py-2.5 text-sm text-no">
            {error}
          </div>
        )}
        <ItemFormFields
          draft={draft}
          setDraft={setDraft}
          categories={categories}
          items={items}
          canRemoveExistingRows={isAdmin}
          autoFocus={!editingItem}
        />
        {editingItem && (editingItem.isContainer || draft.isContainer) && onOpenContainer && (
          <button
            type="button"
            onClick={() => onOpenContainer(editingItem)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-warn hover:underline cursor-pointer"
          >
            <Box className="w-4 h-4" aria-hidden="true" />
            Inhalt dieser Kiste verwalten
          </button>
        )}
      </form>
    </Modal>
  );
};
