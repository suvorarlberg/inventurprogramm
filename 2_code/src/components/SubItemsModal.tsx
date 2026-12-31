import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Copy,
  ListPlus,
  MapPin,
  PackagePlus,
  Plus,
  QrCode,
  Search,
  Trash2,
  Unlink,
} from 'lucide-react';
import { CategoryInfo, InventoryItem } from '../types';
import { formatStockDisplay, roundStock } from '../utils/units';
import { rankItems } from '../logic/search';
import {
  buildItemsFromDraft,
  checkDraft,
  draftFromItem,
  emptyDraft,
  ItemDraft,
} from '../logic/itemDraft';
import { ItemFormFields, newItemId } from './ItemEditor';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { useDelayedSearch } from '../hooks/useDelayedSearch';
import { SearchInput } from './ui/SearchInput';

interface SubItemsModalProps {
  parentItem: InventoryItem | null;
  items: InventoryItem[];
  categories: CategoryInfo[];
  onClose: () => void;
  /** Neue Unterartikel anlegen (Recht „Neue Artikel anlegen“) */
  canCreate: boolean;
  /** Unterartikel bearbeiten (nur Admins) */
  canEdit: boolean;
  /** Artikel speichern, entfernte Flaschengrößen löschen */
  onSaveItems: (upserts: InventoryItem[], deleteIds: string[]) => void;
  onAssignExistingItemToParent: (itemId: string, parentItem: InventoryItem | null) => void;
  onDeleteSubItem?: (itemId: string) => void;
  onChangeParentLocationRequest?: (parentItem: InventoryItem) => void;
  onCloneParentItem?: (parentItem: InventoryItem) => void;
}

/**
 * Parst eine Zeile im Schnell-Listen-Modus für Unterartikel in einer Kiste, z. B.:
 * - "10 Stück Edding schwarz"
 * - "3 Packung Moderationskarten"
 * - "Scheren" (-> 1 Stück Scheren)
 * - "Klebeband; 4; Rolle"
 */
export function parseBulkSubItemLine(
  rawLine: string,
  parentItem: InventoryItem,
  indexOffset: number,
): InventoryItem | null {
  const trimmed = rawLine.trim().replace(/^[-*•]\s*/, '');
  if (!trimmed) return null;

  let name = trimmed;
  let quantity = 1;
  let unit = 'Stück';

  // Format 1: Semikolon-getrennt "Name; Menge; Einheit"
  if (trimmed.includes(';')) {
    const parts = trimmed.split(';').map((p) => p.trim());
    if (parts[0]) {
      name = parts[0];
      if (parts[1]) {
        const parsedQty = parseFloat(parts[1].replace(',', '.'));
        if (!isNaN(parsedQty) && parsedQty >= 0) quantity = roundStock(parsedQty);
      }
      if (parts[2]) {
        unit = parts[2];
      }
    }
  } else {
    // Format 2: "10 Stück Edding schwarz" oder "5x Flipchart-Marker"
    const matchQtyUnitName = trimmed.match(
      /^(\d+(?:[.,]\d+)?)\s*(?:x\s+|\s+)(Stück|Stk|Rolle|Rollen|Packung|Packungen|Pkg|Set|Sets|Paar|Dose|Dosen|Flasche|Flaschen|Meter|m|Kiste|Kisten|Box)?\s*(.+)$/i,
    );
    if (matchQtyUnitName) {
      const parsedQty = parseFloat(matchQtyUnitName[1].replace(',', '.'));
      if (!isNaN(parsedQty) && parsedQty >= 0) {
        quantity = roundStock(parsedQty);
      }
      const rawUnit = matchQtyUnitName[2]?.trim();
      if (rawUnit) {
        const uLower = rawUnit.toLowerCase();
        if (uLower === 'stk' || uLower === 'stück') unit = 'Stück';
        else if (uLower.startsWith('roll')) unit = 'Rolle';
        else if (uLower.startsWith('pack') || uLower === 'pkg') unit = 'Packung';
        else if (uLower.startsWith('flasch')) unit = 'Flasche';
        else if (uLower.startsWith('dos')) unit = 'Dose';
        else unit = rawUnit;
      }
      name = matchQtyUnitName[3].trim();
    }
  }

  if (!name) return null;

  const now = new Date().toISOString();
  return {
    id: `item-sub-${Date.now()}-${indexOffset}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    category: parentItem.category,
    categoryLabel: parentItem.categoryLabel,
    unit,
    allowFractions: true,
    isReturnable: parentItem.isReturnable,
    quantity,
    minStock: 1,
    location: parentItem.location,
    parentItemId: parentItem.id,
    aliases: [name.toLowerCase().split(/\s+/)[0], parentItem.name.toLowerCase()].filter(Boolean),
    updatedAt: now,
  };
}

type AddMode = 'single' | 'bulk' | 'existing';

/**
 * Kiste mit ihren Unterartikeln. Links das Formular (wie „Neuer Artikel“), rechts der Inhalt.
 * Ein Klick auf einen Unterartikel öffnet ihn links zum Bearbeiten. Am Handy zwei Reiter.
 */
export const SubItemsModal: React.FC<SubItemsModalProps> = ({
  parentItem,
  items,
  categories,
  onClose,
  canCreate,
  canEdit,
  onSaveItems,
  onAssignExistingItemToParent,
  onDeleteSubItem,
  onChangeParentLocationRequest,
  onCloneParentItem,
}) => {
  const [mobileTab, setMobileTab] = useState<'list' | 'form'>('list');
  const [mode, setMode] = useState<AddMode>(canCreate ? 'single' : 'existing');
  const [editingSub, setEditingSub] = useState<InventoryItem | null>(null);
  const [draft, setDraft] = useState<ItemDraft>(() => emptyDraft(categories[0]));
  const [message, setMessage] = useState<{ tone: 'ok' | 'no'; text: string } | null>(null);
  const [bulkText, setBulkText] = useState('');
  const search = useDelayedSearch();
  const existingSearch = search.query;

  const parentId = parentItem?.id;
  const defaultCategory = useMemo(
    () =>
      categories.find(
        (c) => c.id === parentItem?.category && c.defaultUnitProfile !== 'beverage',
      ) ||
      categories.find((c) => c.defaultUnitProfile !== 'beverage') ||
      categories[0],
    [categories, parentItem?.category],
  );

  function startNew() {
    setEditingSub(null);
    setDraft(emptyDraft(defaultCategory, parentItem));
    setMessage(null);
  }

  // Beim Öffnen einer anderen Kiste alles zurücksetzen
  useEffect(() => {
    if (!parentId) return;
    setMobileTab('list');
    setMode(canCreate ? 'single' : 'existing');
    setBulkText('');
    search.set('');
    startNew();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parentId]);

  const currentSubItems = useMemo(() => {
    if (!parentId) return [];
    return items
      .filter((i) => i.parentItemId === parentId)
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }, [items, parentId]);

  const availableExistingItems = useMemo(() => {
    if (!parentItem) return [];
    const candidates = items.filter(
      (i) =>
        i.id !== parentItem.id &&
        i.parentItemId !== parentItem.id &&
        parentItem.parentItemId !== i.id &&
        !i.isContainer &&
        !items.some((c) => c.parentItemId === i.id),
    );
    return existingSearch.trim() ? rankItems(candidates, existingSearch) : candidates;
  }, [items, parentItem, existingSearch]);

  if (!parentItem) return null;

  function openSub(sub: InventoryItem) {
    if (!canEdit) return;
    setEditingSub(sub);
    setDraft(draftFromItem(sub, items, categories));
    setMode('single');
    setMessage(null);
    setMobileTab('form');
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!parentItem) return;
    const check = checkDraft(draft);
    if (!check.ok) {
      setMessage({ tone: 'no', text: check.message || 'Bitte die Angaben prüfen.' });
      return;
    }
    const result = buildItemsFromDraft(
      { ...draft, parentItemId: parentItem.id },
      {
        original: editingSub,
        items,
        categories,
        now: new Date().toISOString(),
        newId: newItemId,
      },
    );
    onSaveItems(result.upserts, result.deleteIds);
    const name = draft.name.trim();
    if (editingSub) {
      setMessage({ tone: 'ok', text: `„${name}“ wurde gespeichert.` });
      setEditingSub(result.upserts[0] || null);
    } else {
      setMessage({ tone: 'ok', text: `„${name}“ liegt jetzt in „${parentItem.name}“.` });
      const keepCategory = categories.find((c) => c.id === draft.category);
      setDraft(emptyDraft(keepCategory, parentItem));
    }
  }

  function handleAddBulk(e: React.FormEvent) {
    e.preventDefault();
    if (!parentItem || !bulkText.trim()) return;
    const created = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line, idx) => parseBulkSubItemLine(line, parentItem, idx))
      .filter((x): x is InventoryItem => Boolean(x));
    if (created.length > 0) {
      onSaveItems(created, []);
      setBulkText('');
      setMessage({ tone: 'ok', text: `${created.length} Unterartikel angelegt.` });
    }
  }

  const modeButton = (id: AddMode, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      aria-pressed={mode === id}
      onClick={() => {
        setMode(id);
        setMessage(null);
        if (id === 'single' && editingSub) startNew();
      }}
      className={`flex-1 min-h-10 flex items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold cursor-pointer ${
        mode === id ? 'bg-raised text-fg' : 'text-muted hover:text-fg'
      }`}
    >
      {icon}
      {label}
    </button>
  );

  const formPanel = (
    <div className="space-y-4 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-bold text-fg text-base">
          {editingSub ? `„${editingSub.name}“ bearbeiten` : 'Unterartikel hinzufügen'}
        </h4>
        {editingSub && canCreate && (
          <Button onClick={startNew} className="!min-h-9 text-sm">
            <Plus className="w-4 h-4" aria-hidden="true" />
            Neuer Unterartikel
          </Button>
        )}
      </div>

      {!editingSub && (
        <div className="flex gap-1 rounded-lg border border-line bg-page p-1">
          {canCreate &&
            modeButton('single', 'Einzeln', <Plus className="w-3.5 h-3.5" aria-hidden="true" />)}
          {canCreate &&
            modeButton(
              'bulk',
              'Schnellliste',
              <ListPlus className="w-3.5 h-3.5" aria-hidden="true" />,
            )}
          {modeButton(
            'existing',
            'Vorhandene reinlegen',
            <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />,
          )}
        </div>
      )}

      {message && (
        <div
          role={message.tone === 'no' ? 'alert' : 'status'}
          className={`rounded-lg border px-3 py-2.5 text-sm ${message.tone === 'no' ? 'border-no text-no' : 'border-ok text-ok'}`}
        >
          {message.text}
        </div>
      )}

      {mode === 'single' && (canCreate || editingSub) && (
        <form onSubmit={handleSave} className="space-y-4">
          <ItemFormFields
            draft={draft}
            setDraft={setDraft}
            categories={categories}
            items={items}
            canRemoveExistingRows={canEdit}
            twoColumns={false}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {editingSub ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => {
                    onAssignExistingItemToParent(editingSub.id, null);
                    startNew();
                  }}
                >
                  <Unlink className="w-4 h-4" aria-hidden="true" />
                  Aus Kiste nehmen
                </Button>
                {onDeleteSubItem && (
                  <Button
                    variant="no"
                    onClick={() => {
                      if (
                        window.confirm(`„${editingSub.name}“ komplett aus dem Bestand löschen?`)
                      ) {
                        onDeleteSubItem(editingSub.id);
                        startNew();
                      }
                    }}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    Löschen
                  </Button>
                )}
              </div>
            ) : (
              <span />
            )}
            <Button type="submit" variant="primary">
              {editingSub ? 'Speichern' : `In „${parentItem.name}“ anlegen`}
            </Button>
          </div>
        </form>
      )}

      {mode === 'bulk' && canCreate && !editingSub && (
        <form onSubmit={handleAddBulk} className="space-y-2.5">
          <p className="text-sm text-muted">
            Ein Unterartikel pro Zeile. Menge und Einheit am Zeilenanfang werden erkannt.
          </p>
          <textarea
            rows={7}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            aria-label="Unterartikel, einer pro Zeile"
            placeholder={'10 Stück Edding schwarz\n3 Packung Moderationskarten\n2 Rolle Kreppband'}
            className="w-full p-3 rounded-lg bg-page border border-control text-base text-fg font-mono focus:outline-none focus:border-fg"
          />
          <Button type="submit" variant="primary" fullWidth disabled={!bulkText.trim()}>
            <ListPlus className="w-4 h-4" aria-hidden="true" />
            Alle Zeilen anlegen
          </Button>
        </form>
      )}

      {mode === 'existing' && !editingSub && (
        <div className="space-y-2">
          <label className="relative block">
            <Search
              className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <SearchInput
              key={search.revision}
              initialText={search.query}
              onType={search.type}
              aria-label="Vorhandenen Artikel suchen"
              placeholder="Vorhandenen Artikel suchen"
              className="w-full min-h-11 pl-9 pr-3 rounded-lg bg-page border border-control text-base text-fg focus:outline-none focus:border-fg"
            />
          </label>
          <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
            {availableExistingItems.length === 0 ? (
              <p className="text-sm text-muted text-center py-3">
                Keine passenden Artikel gefunden.
              </p>
            ) : (
              availableExistingItems.slice(0, 60).map((candidate) => {
                const otherParent = candidate.parentItemId
                  ? items.find((p) => p.id === candidate.parentItemId)
                  : undefined;
                return (
                  <div
                    key={candidate.id}
                    className="p-2.5 rounded-lg bg-page border border-line flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-fg truncate">{candidate.name}</div>
                      <div className="text-xs text-muted truncate">
                        {formatStockDisplay(candidate).primaryText}
                        {otherParent ? ` · jetzt in ${otherParent.name}` : ''}
                      </div>
                    </div>
                    <Button
                      className="!min-h-9 shrink-0 text-sm"
                      onClick={() => onAssignExistingItemToParent(candidate.id, parentItem)}
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      Reinlegen
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );

  const listPanel = (
    <div className="min-w-0 flex flex-col">
      <div className="flex items-center justify-between gap-2 pb-2">
        <h4 className="font-bold text-fg text-base">In dieser Kiste ({currentSubItems.length})</h4>
        {canEdit && currentSubItems.length > 0 && (
          <span className="text-xs text-muted">Antippen zum Bearbeiten</span>
        )}
      </div>
      {currentSubItems.length === 0 ? (
        <p className="rounded-lg border border-line bg-page p-4 text-sm text-muted text-center">
          Noch leer.
        </p>
      ) : (
        <ul className="rounded-lg border border-line overflow-hidden">
          {currentSubItems.map((sub) => {
            const selected = editingSub?.id === sub.id;
            const content = (
              <>
                <span className="min-w-0">
                  <span className="block font-semibold text-sm text-fg truncate">{sub.name}</span>
                  <span className="block text-xs text-muted truncate">
                    {categories.find((c) => c.id === sub.category)?.shortLabel || ''}
                  </span>
                </span>
                <strong className="text-sm text-fg shrink-0">
                  {formatStockDisplay(sub).primaryText}
                </strong>
              </>
            );
            return (
              <li key={sub.id} className="border-b border-line last:border-b-0">
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => openSub(sub)}
                    aria-current={selected ? 'true' : undefined}
                    className={`w-full min-h-14 flex items-center justify-between gap-3 px-3 text-left cursor-pointer border-l-4 ${
                      selected
                        ? 'border-accent-500 bg-accent-500/15'
                        : 'border-transparent hover:bg-raised'
                    }`}
                  >
                    {content}
                  </button>
                ) : (
                  <div className="min-h-14 flex items-center justify-between gap-3 px-3">
                    {content}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      maxWidth="6xl"
      icon={<Box className="w-5 h-5 text-warn" aria-hidden="true" />}
      title={parentItem.name}
      subtitle={
        <span className="inline-flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            {parentItem.location || 'Noch kein Stellplatz'} · alle Unterartikel liegen hier
          </span>
          {onChangeParentLocationRequest && (
            <button
              type="button"
              onClick={() => onChangeParentLocationRequest(parentItem)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-fg hover:underline cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
              Stellplatz ändern
            </button>
          )}
          {onCloneParentItem && (
            <button
              type="button"
              onClick={() => onCloneParentItem(parentItem)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-fg hover:underline cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              Kiste mit Inhalt klonen
            </button>
          )}
        </span>
      }
      footer={
        <Button variant="primary" onClick={onClose}>
          Fertig
        </Button>
      }
    >
      <div className="lg:hidden grid grid-cols-2 gap-1 rounded-lg border border-line bg-page p-1 mb-4">
        <button
          type="button"
          aria-pressed={mobileTab === 'list'}
          onClick={() => setMobileTab('list')}
          className={`min-h-10 rounded-lg text-sm font-semibold cursor-pointer ${mobileTab === 'list' ? 'bg-raised text-fg' : 'text-muted'}`}
        >
          Inhalt ({currentSubItems.length})
        </button>
        <button
          type="button"
          aria-pressed={mobileTab === 'form'}
          onClick={() => setMobileTab('form')}
          className={`min-h-10 rounded-lg text-sm font-semibold cursor-pointer ${mobileTab === 'form' ? 'bg-raised text-fg' : 'text-muted'}`}
        >
          {editingSub ? 'Bearbeiten' : 'Hinzufügen'}
        </button>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-6">
        <div className={mobileTab === 'form' ? '' : 'hidden lg:block'}>{formPanel}</div>
        <div
          className={`lg:border-l lg:border-line lg:pl-6 ${mobileTab === 'list' ? '' : 'hidden lg:block'}`}
        >
          {listPanel}
          {mobileTab === 'list' && (
            <div className="lg:hidden pt-3">
              <Button
                variant="primary"
                fullWidth
                onClick={() => {
                  startNew();
                  setMobileTab('form');
                }}
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                {canCreate ? 'Unterartikel hinzufügen' : 'Vorhandenen reinlegen'}
              </Button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
