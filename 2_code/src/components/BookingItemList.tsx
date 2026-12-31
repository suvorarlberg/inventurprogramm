import { drinkGroupMembers } from '../logic/stock';
import { scoreItem } from '../logic/search';
import React, { useMemo } from 'react';
import { Plus, QrCode, Search } from 'lucide-react';
import type { InventoryItem } from '../types';
import { CATEGORIES } from '../data/defaultData';
import type { OpenBookingViewState } from './OpenBookingView.state';
import { BookingCard } from './BookingCard';
import { SearchInput } from './ui/SearchInput';

/** Teil von OpenBookingView, aus OpenBookingView.tsx herausgelöst. */
export const BookingItemList: React.FC<{ s: OpenBookingViewState }> = ({ s }) => {
  const {
    cart,
    expandedBoxIds,
    filteredItems,
    items,
    mode,
    openWithdrawnByItem,
    searchQuery,
    search,
    selectedCategory,
    setGlobalScannerOpen,
    setSearchFocused,
    canCreateItems,
    openNewItem,
    setSelectedCategory,
    settings,
    subItemsByParentId,
    transactions,
    unitPreference,
  } = s;

  // Alles, wovon die Karten abhängen, außer der Suche. Beim Tippen bleibt das Objekt gleich, und nur
  // Karten, die dazukommen oder sich ändern, werden neu gezeichnet.
  const cardState = useMemo(
    () => s,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      cart,
      expandedBoxIds,
      items,
      mode,
      openWithdrawnByItem,
      settings,
      subItemsByParentId,
      transactions,
      unitPreference,
    ],
  );

  // Getränke mit mehreren Flaschengrößen sind eine Karte mit einer Zeile je Größe.
  const bookingCards = useMemo(() => {
    const seen = new Set<string>();
    const cards: { key: string; members: InventoryItem[]; groupName?: string }[] = [];
    for (const item of filteredItems) {
      const groupId = item.drinkGroupId;
      if (groupId) {
        if (seen.has(groupId)) continue;
        seen.add(groupId);
        const members = drinkGroupMembers(items, groupId).filter((m) => !m.parentItemId);
        if (members.length > 1) {
          cards.push({
            key: `group:${groupId}`,
            members,
            groupName: item.drinkGroupName || item.name,
          });
          continue;
        }
      }
      cards.push({ key: item.id, members: [item] });
    }
    return cards;
  }, [filteredItems, items]);

  return (
    <div className="space-y-3">
      {/* Kategorie-Filter & Suchleiste. Untereinander, damit die Suche nie zu schmal wird. */}
      <div className="flex flex-col gap-2.5">
        <div className="flex min-w-0 gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-white text-on-accent'
                : 'bg-panel text-fg border border-line hover:bg-raised'
            }`}
          >
            Alle ({items.length})
          </button>
          {(settings.categories || CATEGORIES).map((cat) => {
            const count = items.filter((i) => i.category === cat.id).length;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-accent-500 text-on-accent'
                    : 'bg-panel text-fg border border-line hover:bg-raised'
                }`}
              >
                {cat.shortLabel || cat.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <SearchInput
              key={search.revision}
              initialText={search.query}
              onType={search.type}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              aria-label="Artikel oder Stellplatz suchen"
              placeholder="Artikel oder Stellplatz suchen (z. B. Bier, GER-E0-P01)..."
              className="w-full pl-9 pr-8 py-2 rounded-lg bg-panel border border-line focus:border-fg focus:outline-none text-sm text-fg placeholder:text-muted"
              clearButton={{
                className:
                  'absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted hover:text-fg cursor-pointer',
                content: '✕',
              }}
            />
          </div>
          <button
            type="button"
            onClick={() => setGlobalScannerOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-accent-500/15 hover:bg-accent-500/25 border border-control text-fg text-xs font-bold whitespace-nowrap cursor-pointer shrink-0 transition"
            aria-label="Stellplatz-QR scannen"
            title="Stellplatz-QR-Code scannen oder Regal auswählen, um Artikel zu filtern oder nachträglich zuzuweisen"
          >
            <QrCode className="w-4 h-4 text-fg" aria-hidden="true" />
            <span className="hidden sm:inline">Stellplatz-QR</span>
          </button>
          {canCreateItems && (
            <button
              type="button"
              onClick={openNewItem}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-control text-fg text-xs font-bold whitespace-nowrap cursor-pointer shrink-0 hover:bg-raised"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Neuer Artikel</span>
              <span className="sm:hidden">Neu</span>
            </button>
          )}
        </div>
      </div>

      {/* Artikel-Karten */}
      {filteredItems.length === 0 ? (
        <div className="bg-panel border border-line rounded-lg p-8 text-center space-y-2">
          <p className="font-semibold text-fg text-sm sm:text-base">
            {items.length === 0
              ? 'Noch keine Artikel im Vereinskeller angelegt.'
              : 'Keine Artikel für diesen Filter gefunden.'}
          </p>
          <p className="text-xs text-muted">
            {items.length === 0
              ? 'Wechsle oben auf „Admin / Inventur“, um deine eigenen Artikel anzulegen oder per CSV/Excel zu importieren.'
              : 'Probiere eine andere Kategorie oder ändere deinen Suchbegriff.'}
          </p>
        </div>
      ) : null}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {bookingCards.map(({ key, members, groupName }) => (
          <BookingCard
            key={key}
            members={members}
            groupName={groupName}
            contentMatchesSearch={
              Boolean(searchQuery.trim()) &&
              (subItemsByParentId[members[0].id] || []).some(
                (sub) => scoreItem(sub, searchQuery) > 0,
              )
            }
            s={cardState}
          />
        ))}
      </div>
    </div>
  );
};
