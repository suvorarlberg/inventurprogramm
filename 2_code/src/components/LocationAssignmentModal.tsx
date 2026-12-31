import React, { useMemo, useState } from 'react';
import {
  Box,
  Check,
  CheckSquare,
  Filter,
  MapPin,
  Plus,
  QrCode,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { InventoryItem } from '../types';
import {
  itemMatchesLocationSpot,
  parseStorageLocationInput,
  StorageLocationSpot,
} from '../utils/storageLocations';
import { formatStockDisplay } from '../utils/units';
import { useDelayedSearch } from '../hooks/useDelayedSearch';
import { SearchInput } from './ui/SearchInput';

interface LocationAssignmentModalProps {
  spot: StorageLocationSpot | null;
  items: InventoryItem[];
  onClose: () => void;
  onAssignItemToSpot: (itemId: string, spot: StorageLocationSpot | null) => void;
  onAssignMultipleItemsToSpot?: (itemIds: string[], spot: StorageLocationSpot | null) => void;
  onFilterBySpot?: (spot: StorageLocationSpot) => void;
  onSwitchSpotRequest?: () => void;
  onManageSubItems?: (parentItem: InventoryItem) => void;
}

export const LocationAssignmentModal: React.FC<LocationAssignmentModalProps> = ({
  spot,
  items,
  onClose,
  onAssignItemToSpot,
  onAssignMultipleItemsToSpot,
  onFilterBySpot,
  onSwitchSpotRequest,
  onManageSubItems,
}) => {
  const search = useDelayedSearch();
  const searchQuery = search.query;
  const [onlyUnassignedFilter, setOnlyUnassignedFilter] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);

  // Gruppiere Hauptartikel / Kisten auf diesem Stellplatz (Unterartikel hängen an ihrer Kiste)
  const assignedItems = useMemo(() => {
    if (!spot) return [];
    return items.filter(
      (item) =>
        itemMatchesLocationSpot(item.location, spot) &&
        (!item.parentItemId ||
          !items.some(
            (p) => p.id === item.parentItemId && itemMatchesLocationSpot(p.location, spot),
          )),
    );
  }, [items, spot]);

  const otherItems = useMemo(() => {
    if (!spot) return [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (itemMatchesLocationSpot(item.location, spot)) return false;
      // Unterartikel ohne Suche nicht doppelt auflisten, da sie über ihre Kiste verschoben werden
      if (!q && item.parentItemId) return false;
      if (onlyUnassignedFilter && item.location?.trim()) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.location || '').toLowerCase().includes(q) ||
        item.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [items, spot, searchQuery, onlyUnassignedFilter]);

  function toggleSelectItem(id: string) {
    setSelectedItemIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function handleSelectAllVisible() {
    const visibleIds = otherItems.map((i) => i.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedItemIds.includes(id));
    if (allSelected) {
      setSelectedItemIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedItemIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  function handleAssignSelectedBulk() {
    if (!spot || selectedItemIds.length === 0) return;
    if (onAssignMultipleItemsToSpot) {
      onAssignMultipleItemsToSpot(selectedItemIds, spot);
    } else {
      for (const id of selectedItemIds) {
        onAssignItemToSpot(id, spot);
      }
    }
    setSelectedItemIds([]);
  }

  if (!spot) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-page backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-panel border border-control rounded-lg p-4 sm:p-5 space-y-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Kopfbereich mit Stellplatz-Name in Schriftform & Code */}
        <div className="flex items-start justify-between gap-3 border-b border-line pb-3.5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-lg bg-accent-500/15 border border-control flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5 text-fg" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold text-sm sm:text-base px-2.5 py-0.5 rounded-lg bg-accent-500 text-on-accent">
                  {spot.code}
                </span>
                <span className="text-xs font-semibold text-fg">{spot.levelAndSpotText}</span>
              </div>
              <h3 className="font-bold text-fg text-sm sm:text-base mt-1">
                {spot.shelfName} ({spot.shelfId})
              </h3>
              <p className="text-xs text-muted">
                Verknüpfe Artikel mit diesem Stellplatz oder filtere die Buchungsliste.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-raised hover:bg-raised text-fg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Schnell-Aktionen oben */}
        <div className="flex flex-wrap gap-2">
          {onFilterBySpot && (
            <button
              type="button"
              onClick={() => {
                onFilterBySpot(spot);
                onClose();
              }}
              className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-xs sm:text-sm cursor-pointer"
            >
              <Filter className="w-4 h-4" />
              <span>Artikel dieses Stellplatzes buchen ({assignedItems.length})</span>
            </button>
          )}
          {onSwitchSpotRequest && (
            <button
              type="button"
              onClick={onSwitchSpotRequest}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-raised hover:bg-raised text-fg text-xs font-semibold border border-control cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>Anderen Platz scannen / wählen</span>
            </button>
          )}
        </div>

        {/* 1. Bereits diesem Stellplatz zugewiesene Artikel */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-ok">
              Aktuell auf {spot.code} hinterlegt ({assignedItems.length})
            </h4>
          </div>

          {assignedItems.length === 0 ? (
            <div className="p-3.5 rounded-lg bg-page border border-line text-xs text-muted text-center">
              Diesem Stellplatz ist noch kein Artikel zugewiesen. Tippe unten einfach auf die
              Artikel, die hier im Regal stehen!
            </div>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {assignedItems.map((item) => {
                const subItems = items.filter((s) => s.parentItemId === item.id);
                return (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-lg bg-accent-500/10 border border-ok space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-xs sm:text-sm text-fg truncate">
                            {item.name}
                          </span>
                          {subItems.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-warn/20 text-warn border border-warn">
                              <Box className="w-3 h-3" />
                              <span>Kiste ({subItems.length} Unterartikel)</span>
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-ok">
                          Bestand: {formatStockDisplay(item).primaryText}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onManageSubItems && (
                          <button
                            type="button"
                            onClick={() => onManageSubItems(item)}
                            className="px-2 py-1.5 rounded-lg bg-panel hover:bg-raised text-warn border border-warn text-xs flex items-center gap-1 cursor-pointer"
                            title="Unterartikel in dieser Kiste ansehen oder anlegen"
                          >
                            <Box className="w-3.5 h-3.5" />
                            <span>Inhalt ({subItems.length})</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onAssignItemToSpot(item.id, null)}
                          className="px-2.5 py-1.5 rounded-lg bg-panel hover:bg-no/20 text-fg hover:text-no border border-control text-xs flex items-center gap-1 cursor-pointer"
                          title="Stellplatz-Zuweisung entfernen"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Lösen</span>
                        </button>
                      </div>
                    </div>
                    {subItems.length > 0 && (
                      <div className="pl-2.5 border-l-2 border-warn text-[11px] text-fg flex flex-wrap gap-1">
                        {subItems.map((sub) => (
                          <span
                            key={sub.id}
                            className="px-2 py-0.5 rounded bg-page border border-line text-[10px] text-fg"
                          >
                            {sub.name} ({formatStockDisplay(sub).primaryText})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. Nachträglich Artikel (einzeln oder mehrere auf einmal) mit diesem Stellplatz verbinden */}
        <div className="space-y-2.5 pt-2 border-t border-line">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-fg">
                Artikel (einzeln oder mehrere) mit {spot.code} verbinden
              </h4>
              <p className="text-[11px] text-muted">
                Hake mehrere Artikel an oder klicke rechts direkt auf „+ Hierher legen“:
              </p>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setOnlyUnassignedFilter((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition ${
                  onlyUnassignedFilter
                    ? 'bg-warn text-on-accent border-warn'
                    : 'bg-page text-fg border-control hover:border-control'
                }`}
              >
                {onlyUnassignedFilter ? '✓ Nur ohne Stellplatz' : 'Nur ohne Stellplatz'}
              </button>
              {otherItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAllVisible}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-raised hover:bg-raised text-fg border border-control cursor-pointer"
                >
                  {otherItems.every((i) => selectedItemIds.includes(i.id))
                    ? 'Auswahl aufheben'
                    : `Alle (${otherItems.length}) markieren`}
                </button>
              )}
            </div>
          </div>

          {selectedItemIds.length > 0 && (
            <div className="p-2.5 rounded-lg bg-accent-500/15 border border-control flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
              <div className="text-xs text-fg font-semibold">
                {selectedItemIds.length} Artikel ausgewählt für Stellplatz{' '}
                <span className="font-mono font-bold text-fg">{spot.code}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedItemIds([])}
                  className="px-2.5 py-1.5 rounded-lg bg-panel hover:bg-raised text-fg text-xs cursor-pointer"
                >
                  Auswahl löschen
                </button>
                <button
                  type="button"
                  onClick={handleAssignSelectedBulk}
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-xs cursor-pointer"
                >
                  <Check className="w-4 h-4 stroke-[2.5]" />
                  <span>
                    Alle {selectedItemIds.length} Artikel auf {spot.code} legen
                  </span>
                </button>
              </div>
            </div>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <SearchInput
              key={search.revision}
              initialText={search.query}
              onType={search.type}
              placeholder="Artikel suchen..."
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-page border border-control text-xs sm:text-sm text-fg focus:outline-none focus:border-fg"
            />
          </div>

          <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
            {otherItems.length === 0 ? (
              <p className="text-xs text-muted text-center py-4">
                Keine weiteren passenden Artikel gefunden.
              </p>
            ) : (
              otherItems.map((item) => {
                const currentParsed = parseStorageLocationInput(item.location);
                const subCount = items.filter((s) => s.parentItemId === item.id).length;
                const isSelected = selectedItemIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    onClick={() => toggleSelectItem(item.id)}
                    className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition ${
                      isSelected
                        ? 'bg-accent-500/15 border-control'
                        : 'bg-page border-line hover:border-control'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectItem(item.id);
                        }}
                        className="text-fg shrink-0 cursor-pointer"
                        title="Für Mehrfach-Zuweisung auswählen"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-fg" />
                        ) : (
                          <Square className="w-4 h-4 text-muted" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-xs sm:text-sm text-fg truncate">
                            {item.name}
                          </span>
                          {subCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-warn/20 text-warn border border-warn">
                              <Box className="w-3 h-3" />
                              <span>inkl. {subCount} Unterart.</span>
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted truncate">
                          Bestand: {formatStockDisplay(item).primaryText}
                          {item.location
                            ? ` • Aktuell: ${currentParsed ? currentParsed.code : item.location}`
                            : ' • Noch kein Stellplatz'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAssignItemToSpot(item.id, spot);
                        setSelectedItemIds((prev) => prev.filter((id) => id !== item.id));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-accent-500/20 hover:bg-accent-500 text-fg hover:text-on-accent font-bold text-xs border border-control transition flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Hierher legen</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-line">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-xs sm:text-sm cursor-pointer"
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>Fertig</span>
          </button>
        </div>
      </div>
    </div>
  );
};
