import React, { useMemo, useState } from 'react';
import { Box, Check, Edit3, Plus, Search, X } from 'lucide-react';
import type { CategoryInfo, InventoryItem } from '../types';
import { rankItems, normalizeSearchText } from '../logic/search';
import { bottlesPerUnit, drinkGroupMembers, formatLiters, litersOfItem } from '../logic/stock';
import { parseNumber } from '../logic/itemDraft';
import { formatGermanNumber, formatStockDisplay, pluralizeUnit, roundStock } from '../utils/units';
import { ItemEditorModal } from './ItemEditor';
import { Button } from './ui/Button';
import { useDelayedSearch } from '../hooks/useDelayedSearch';
import { SearchInput } from './ui/SearchInput';

interface InventoryViewProps {
  items: InventoryItem[];
  categories: CategoryInfo[];
  currentUserName: string;
  isAdmin: boolean;
  canCreateItems: boolean;
  onSaveCounts: (quantities: Record<string, number>, personName: string) => void;
  onSaveItems: (upserts: InventoryItem[], deleteIds: string[]) => void;
}

/** Eine Zeile der Zählliste: ein Artikel oder ein Getränk mit allen Flaschengrößen */
type Row = { key: string; items: InventoryItem[]; drink: boolean };

/** Wie ein Artikel gezählt wird: Flaschen bei Getränken, sonst Haupt- und ggf. Untereinheit */
function countUnit(item: InventoryItem): string {
  if (item.litersPerBottle) return 'Fl.';
  return item.unit;
}

/** Bisheriger Bestand als Zahl in der Zähleinheit */
function currentCount(item: InventoryItem): number {
  if (item.litersPerBottle) return roundStock(item.quantity * bottlesPerUnit(item));
  return item.quantity;
}

/**
 * Inventur: gezählte Bestände eintragen. Eigener Bereich, sichtbar mit dem Recht „Inventur“.
 * Die Suche steht gleich oben. Findet sie nichts, kann man den Artikel direkt anlegen.
 */
export const InventoryView: React.FC<InventoryViewProps> = ({
  items,
  categories,
  currentUserName,
  isAdmin,
  canCreateItems,
  onSaveCounts,
  onSaveItems,
}) => {
  const search = useDelayedSearch();
  const query = search.query;
  const [category, setCategory] = useState<string>('all');
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  const changedIds = useMemo(
    () =>
      Object.keys(counts).filter((id) => {
        const item = items.find((i) => i.id === id);
        const n = parseNumber(counts[id]);
        return item && Number.isFinite(n) && n >= 0 && roundStock(n) !== currentCount(item);
      }),
    [counts, items],
  );

  const rows: Row[] = useMemo(() => {
    const inCategory = items.filter((i) => category === 'all' || i.category === category);
    const ranked = query.trim()
      ? rankItems(inCategory, query, (i) =>
          i.drinkGroupName &&
          normalizeSearchText(i.drinkGroupName).includes(normalizeSearchText(query))
            ? 150
            : 0,
        )
      : [...inCategory].sort((a, b) => {
          const ca = categories.findIndex((c) => c.id === a.category);
          const cb = categories.findIndex((c) => c.id === b.category);
          return ca - cb || a.name.localeCompare(b.name, 'de');
        });
    const seen = new Set<string>();
    const result: Row[] = [];
    for (const item of ranked) {
      if (item.drinkGroupId) {
        if (seen.has(item.drinkGroupId)) continue;
        seen.add(item.drinkGroupId);
        result.push({
          key: item.drinkGroupId,
          items: drinkGroupMembers(items, item.drinkGroupId),
          drink: true,
        });
      } else {
        result.push({ key: item.id, items: [item], drink: Boolean(item.litersPerBottle) });
      }
    }
    return result;
  }, [items, query, category, categories]);

  const exactMatch = rows.some((r) =>
    r.items.some(
      (i) =>
        normalizeSearchText(i.drinkGroupName || i.name) === normalizeSearchText(query) ||
        normalizeSearchText(i.name) === normalizeSearchText(query),
    ),
  );

  function save() {
    const quantities: Record<string, number> = {};
    for (const id of changedIds) {
      const item = items.find((i) => i.id === id)!;
      const n = Math.max(0, parseNumber(counts[id]));
      quantities[id] = item.litersPerBottle ? roundStock(n / bottlesPerUnit(item)) : roundStock(n);
    }
    if (Object.keys(quantities).length === 0) return;
    onSaveCounts(quantities, currentUserName || 'Inventur');
    setCounts({});
    setBanner(`${Object.keys(quantities).length} Zählungen gespeichert.`);
    setTimeout(() => setBanner(null), 4000);
  }

  function openNew() {
    search.applyNow();
    setEditingItem(null);
    setEditorOpen(true);
  }

  const countInput = (item: InventoryItem, label: string) => {
    const value = counts[item.id] ?? formatGermanNumber(currentCount(item));
    const changed = changedIds.includes(item.id);
    return (
      <span className="grid grid-cols-[5.5rem_6.5rem] items-center gap-2 shrink-0">
        <input
          inputMode="decimal"
          value={value}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setCounts((prev) => ({ ...prev, [item.id]: e.target.value }))}
          aria-label={`Gezählt: ${label}`}
          className={`min-h-11 w-full rounded-lg bg-page border px-2 text-center text-base font-semibold text-fg focus:outline-none focus:border-fg ${
            changed ? 'border-ok' : 'border-control'
          }`}
        />
        <span className="text-sm text-muted truncate">
          {pluralizeUnit(countUnit(item), parseNumber(value) || 0)}
        </span>
      </span>
    );
  };

  const editButton = (item: InventoryItem) =>
    isAdmin ? (
      <button
        type="button"
        onClick={() => {
          setEditingItem(item);
          setEditorOpen(true);
        }}
        aria-label={`${item.drinkGroupName || item.name} bearbeiten`}
        className="min-h-9 min-w-9 flex items-center justify-center rounded-lg text-muted hover:text-fg hover:bg-raised cursor-pointer"
      >
        <Edit3 className="w-4 h-4" aria-hidden="true" />
      </button>
    ) : null;

  const metaOf = (item: InventoryItem) => {
    const cat = categories.find((c) => c.id === item.category);
    const parent = item.parentItemId ? items.find((p) => p.id === item.parentItemId) : undefined;
    return [cat?.shortLabel || cat?.label, parent ? `in ${parent.name}` : item.location]
      .filter(Boolean)
      .join(' · ');
  };

  return (
    <div className="space-y-4 pb-28">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-fg">Inventur</h1>
          <p className="text-sm text-muted">
            Gezählten Bestand eintragen. Er gilt sofort nach dem Speichern.
          </p>
        </div>
        <div className="hidden sm:block">
          <Button variant="primary" onClick={save} disabled={changedIds.length === 0}>
            <Check className="w-4 h-4" aria-hidden="true" />
            {changedIds.length > 0 ? `${changedIds.length} Zählungen speichern` : 'Speichern'}
          </Button>
        </div>
      </div>

      {banner && (
        <div role="status" className="rounded-lg border border-ok px-3.5 py-3 text-sm text-ok">
          {banner}
        </div>
      )}

      <div className="flex gap-2">
        <label className="relative block flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <SearchInput
            key={search.revision}
            initialText={search.query}
            onType={search.type}
            placeholder="Artikel suchen oder neu anlegen"
            aria-label="Artikel suchen"
            className="w-full min-h-12 pl-9 pr-10 rounded-lg bg-panel border border-control text-base text-fg placeholder:text-muted focus:border-fg focus:outline-none"
            clearButton={{
              label: 'Suche leeren',
              className:
                'absolute right-1 top-1/2 -translate-y-1/2 min-h-10 min-w-10 flex items-center justify-center text-muted hover:text-fg cursor-pointer',
              content: <X className="w-4 h-4" aria-hidden="true" />,
            }}
          />
        </label>
        {canCreateItems && (
          <Button onClick={openNew} className="shrink-0" aria-label="Neuer Artikel">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Neuer Artikel</span>
          </Button>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'all', label: 'Alle' },
          ...categories.map((c) => ({ id: c.id, label: c.shortLabel || c.label })),
        ].map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={category === c.id}
            onClick={() => setCategory(c.id)}
            className={`min-h-10 px-3.5 rounded-lg text-sm font-semibold whitespace-nowrap cursor-pointer border ${
              category === c.id
                ? 'bg-accent-500 border-accent-500 text-on-accent'
                : 'bg-panel border-line text-fg hover:bg-raised'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {rows.map((row) => {
          if (row.drink) {
            const first = row.items[0];
            const liters = row.items.reduce((sum, i) => {
              const n = parseNumber(counts[i.id] ?? String(currentCount(i)));
              return sum + (Number.isFinite(n) ? n * (i.litersPerBottle || 0) : litersOfItem(i));
            }, 0);
            return (
              <div key={row.key} className="rounded-lg border border-line bg-panel p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-fg">{first.drinkGroupName || first.name}</div>
                    <div className="text-xs text-muted">
                      {metaOf(first)} · gesamt {formatLiters(liters)}
                    </div>
                  </div>
                  {editButton(first)}
                </div>
                {row.items.map((i) => (
                  <div key={i.id} className="flex items-center justify-between gap-3 sm:pl-4">
                    <span className="text-sm text-fg min-w-0">
                      Flaschen à {formatGermanNumber(i.litersPerBottle || 0)} L
                      {bottlesPerUnit(i) > 1 && (
                        <span className="text-muted">
                          {' '}
                          ({i.unit} à {bottlesPerUnit(i)})
                        </span>
                      )}
                    </span>
                    {countInput(i, i.name)}
                  </div>
                ))}
              </div>
            );
          }
          const item = row.items[0];
          return (
            <div
              key={row.key}
              className="rounded-lg border border-line bg-panel p-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 flex items-center gap-1">
                <div className="min-w-0">
                  <div className="font-bold text-fg flex items-center gap-1.5">
                    {item.isContainer && (
                      <Box className="w-4 h-4 text-warn shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{item.name}</span>
                  </div>
                  <div className="text-xs text-muted truncate">
                    {metaOf(item)}
                    <span className="hidden sm:inline">
                      {' '}
                      · bisher {formatStockDisplay(item).primaryText}
                    </span>
                  </div>
                </div>
                {editButton(item)}
              </div>
              {countInput(item, item.name)}
            </div>
          );
        })}

        {rows.length === 0 && (
          <p className="rounded-lg border border-line bg-panel p-6 text-center text-sm text-muted">
            {items.length === 0 ? 'Noch keine Artikel angelegt.' : 'Kein Artikel gefunden.'}
          </p>
        )}

        {canCreateItems && query.trim() && !exactMatch && (
          <button
            type="button"
            onClick={openNew}
            className="w-full min-h-12 flex items-center justify-center gap-2 rounded-lg border border-dashed border-control text-sm font-semibold text-fg hover:bg-raised cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />„{query.trim()}“ als neuen Artikel
            anlegen
          </button>
        )}
      </div>

      {/* Am Handy: Speichern immer unten erreichbar */}
      <div className="sm:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-control bg-panel px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button variant="primary" fullWidth onClick={save} disabled={changedIds.length === 0}>
          <Check className="w-4 h-4" aria-hidden="true" />
          {changedIds.length > 0
            ? `${changedIds.length} Zählungen speichern`
            : 'Noch nichts geändert'}
        </Button>
      </div>

      <ItemEditorModal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        items={items}
        categories={categories}
        editingItem={editingItem}
        initialName={editingItem ? undefined : query.trim()}
        initialCategory={category === 'all' ? undefined : category}
        isAdmin={isAdmin}
        onSave={({ upserts, deleteIds }) => {
          onSaveItems(upserts, deleteIds);
          setBanner(
            `„${upserts[0]?.drinkGroupName || upserts[0]?.name}“ wurde ${editingItem ? 'gespeichert' : 'angelegt'}.`,
          );
          setTimeout(() => setBanner(null), 4000);
          if (!editingItem) search.set('');
        }}
      />
    </div>
  );
};
