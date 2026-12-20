import {
  drinkGroupLiters,
  drinkGroupMembers,
  formatLiters,
  isLow,
  litersOfItem,
} from '../logic/stock';
import { scoreItem } from '../logic/search';
import React, { useMemo } from 'react';
import {
  Search,
  Plus,
  Minus,
  MapPin,
  AlertCircle,
  AlertTriangle,
  Clock,
  Calendar,
  ChevronDown,
  ChevronUp,
  QrCode,
  Box,
} from 'lucide-react';
import type { InventoryItem, SpiceFillLevel } from '../types';
import { CATEGORIES } from '../data/defaultData';
import {
  formatEnteredAmount,
  formatExpiryDate,
  formatGermanNumber,
  formatStockDisplay,
  getDaysUntilExpiry,
  getExpiryStatus,
  pluralizeUnit,
  SPICE_FILL_CONFIG,
} from '../utils/units';
import type { OpenBookingViewState } from './OpenBookingView.state';

/** Teil von OpenBookingView, aus OpenBookingView.tsx herausgelöst. */
export const BookingItemList: React.FC<{ s: OpenBookingViewState }> = ({ s }) => {
  const {
    adjustCartAmount,
    cart,
    expandedBoxIds,
    filteredItems,
    getMaxAllowedForModeInUnit,
    getMaxReturnInUnit,
    getSelectedUnit,
    handleUnitSwitch,
    items,
    mode,
    onUpdateItemSpiceLevel,
    openWithdrawnByItem,
    searchQuery,
    selectedCategory,
    setExactCartAmount,
    setExpandedBoxIds,
    setGlobalScannerOpen,
    setLocationEditingItem,
    setMhdDateDraft,
    setMhdEditingItem,
    setSearchQuery,
    setSearchFocused,
    canCreateItems,
    setNewItemOpen,
    setSelectedCategory,
    setSubItemsManagingParent,
    settings,
    subItemsByParentId,
  } = s;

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
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              aria-label="Artikel oder Stellplatz suchen"
              placeholder="Artikel oder Stellplatz suchen (z. B. Bier, GER-E0-P01)..."
              className="w-full pl-9 pr-8 py-2 rounded-lg bg-panel border border-line focus:border-fg focus:outline-none text-sm text-fg placeholder:text-muted"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted hover:text-fg cursor-pointer"
              >
                ✕
              </button>
            )}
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
              onClick={() => setNewItemOpen(true)}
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
        {bookingCards.map(({ key, members, groupName }) => {
          const item = members[0];
          const isDrinkGroup = members.length > 1;
          const selectedUnit = getSelectedUnit(item);
          const inCartAmount = cart[item.id]?.amount || 0;
          const stockDisplay = formatStockDisplay(item);
          const isLowStock = isLow(item, items, openWithdrawnByItem);
          const isSubUnitActive =
            item.subUnit && selectedUnit.toLowerCase() === item.subUnit.toLowerCase();
          const openPrimary = openWithdrawnByItem[item.id] || 0;
          const maxReturnInUnit = getMaxReturnInUnit(item, openPrimary, selectedUnit);
          const maxAllowedInUnit = getMaxAllowedForModeInUnit(item, mode, selectedUnit);
          const isMaxReached =
            (mode === 'withdraw' || mode === 'return') && inCartAmount >= maxAllowedInUnit;

          return (
            <div
              key={key}
              className={`p-3.5 sm:p-4 rounded-lg border transition flex flex-col justify-between gap-3 ${
                members.some((m) => (cart[m.id]?.amount || 0) > 0)
                  ? 'bg-panel border-control'
                  : 'bg-panel border-line hover:border-control'
              }`}
            >
              {/* Oberer Teil: Titel, Badges & Aktueller Bestand */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="font-bold text-fg text-sm sm:text-base leading-snug">
                      {groupName || item.name}
                    </h3>
                    {item.isReturnable && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-accent-500/15 text-fg border border-control">
                        Leihgerät
                      </span>
                    )}
                    {isLowStock && (
                      <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-warn/15 text-warn border border-warn">
                        <AlertCircle className="w-3 h-3" />
                        Knapp
                      </span>
                    )}
                    {item.expiryDate ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMhdEditingItem(item);
                          setMhdDateDraft(item.expiryDate || '');
                        }}
                        className="cursor-pointer group"
                        title="Ablaufdatum / MHD ansehen oder ändern (Klicken zum Bearbeiten)"
                      >
                        {(() => {
                          const status = getExpiryStatus(item.expiryDate);
                          const formatted = formatExpiryDate(item.expiryDate);
                          const days = getDaysUntilExpiry(item.expiryDate);
                          if (status === 'expired') {
                            return (
                              <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-no/20 text-no border border-no group-hover:bg-no/30 transition">
                                <AlertTriangle className="w-3 h-3 text-no shrink-0" />
                                <span>MHD abgelaufen ({formatted})</span>
                              </span>
                            );
                          }
                          if (status === 'warning') {
                            return (
                              <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-warn/20 text-warn border border-warn group-hover:bg-warn/30 transition">
                                <Clock className="w-3 h-3 text-warn shrink-0" />
                                <span>
                                  MHD{' '}
                                  {days === 0 ? 'heute' : days === 1 ? 'morgen' : `in ${days} T.`} (
                                  {formatted})
                                </span>
                              </span>
                            );
                          }
                          return (
                            <span className="flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-raised text-fg border border-control group-hover:border-control group-hover:text-fg transition">
                              <Calendar className="w-3 h-3 text-fg shrink-0" />
                              <span>MHD: {formatted}</span>
                            </span>
                          );
                        })()}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMhdEditingItem(item);
                          setMhdDateDraft('');
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-raised hover:bg-raised text-muted hover:text-fg border border-control transition cursor-pointer"
                        title="Ablaufdatum / MHD für diesen Artikel eintragen"
                      >
                        <Calendar className="w-3 h-3 text-fg shrink-0" />
                        <span>+ MHD</span>
                      </button>
                    )}
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {item.location ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLocationEditingItem(item);
                        }}
                        className="inline-flex items-center gap-1 text-xs text-fg hover:text-fg bg-page hover:bg-raised px-2 py-0.5 rounded-lg border border-line hover:border-control transition cursor-pointer text-left"
                        title="Stellplatz ändern oder per QR-Code scannen"
                      >
                        <MapPin className="w-3 h-3 text-fg shrink-0" />
                        <span>{item.location}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLocationEditingItem(item);
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-raised hover:bg-raised text-muted hover:text-fg border border-control transition cursor-pointer"
                        title="Stellplatz per QR-Scan oder Auswahl zuweisen"
                      >
                        <QrCode className="w-3 h-3 text-fg shrink-0" />
                        <span>+ Stellplatz / QR</span>
                      </button>
                    )}

                    {(() => {
                      const subItems = subItemsByParentId[item.id] || [];
                      const isBoxExpanded =
                        Boolean(expandedBoxIds[item.id]) ||
                        (Boolean(searchQuery.trim()) &&
                          subItems.some((s) => scoreItem(s, searchQuery) > 0));

                      if (subItems.length > 0) {
                        return (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedBoxIds((prev) => ({
                                  ...prev,
                                  [item.id]: !isBoxExpanded,
                                }));
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg bg-warn/20 hover:bg-warn/30 text-warn border border-warn transition cursor-pointer"
                              title="Kisten-Inhalt / Unterartikel ein- oder ausblenden"
                            >
                              <Box className="w-3 h-3 text-warn shrink-0" />
                              <span>{subItems.length} Unterartikel</span>
                              {isBoxExpanded ? (
                                <ChevronUp className="w-3 h-3" />
                              ) : (
                                <ChevronDown className="w-3 h-3" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSubItemsManagingParent(item);
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-lg bg-raised hover:bg-raised text-fg border border-control cursor-pointer"
                              title="Unterartikel in dieser Kiste verwalten oder hinzufügen"
                            >
                              <span>+ Inhalt</span>
                            </button>
                          </>
                        );
                      }

                      // Unterartikel gibt es nur in Kisten. Leere Kiste: direkt öffnen.
                      if (!item.isContainer) return null;
                      return (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSubItemsManagingParent(item);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg bg-warn/20 hover:bg-warn/30 text-warn border border-warn transition cursor-pointer"
                          title="Kiste öffnen und Inhalt verwalten"
                        >
                          <Box className="w-3 h-3 text-warn shrink-0" />
                          <span>Kiste öffnen (leer)</span>
                        </button>
                      );
                    })()}
                  </div>

                  {mode === 'return' && (
                    <p className="text-xs mt-1">
                      {openPrimary > 0 ? (
                        <span className="text-fg font-medium">
                          Ausgeliehen / Rückgebbar: max.{' '}
                          {formatEnteredAmount(maxReturnInUnit, selectedUnit)}
                        </span>
                      ) : (
                        <span className="text-muted">
                          Aktuell nichts ausgeliehen (0 rückgebbar)
                        </span>
                      )}
                    </p>
                  )}
                </div>

                {/* Bestands-Anzeige rechts */}
                <div className="text-right shrink-0 bg-page px-2.5 py-1.5 rounded-lg border border-line">
                  <div className="text-[10px] uppercase tracking-wider text-muted">Im Keller</div>
                  {isDrinkGroup && item.drinkGroupId ? (
                    <div
                      className={`font-bold text-xs sm:text-sm ${isLowStock ? 'text-warn' : 'text-ok'}`}
                    >
                      {formatLiters(drinkGroupLiters(items, item.drinkGroupId))}
                    </div>
                  ) : (
                    <>
                      <div
                        className={`font-bold text-xs sm:text-sm ${
                          item.quantity <= 0 ? 'text-no' : isLowStock ? 'text-warn' : 'text-ok'
                        }`}
                      >
                        {stockDisplay.primaryText}
                      </div>
                      {item.litersPerBottle ? (
                        <div className="text-[11px] text-muted">
                          {formatLiters(litersOfItem(item))}
                        </div>
                      ) : (
                        stockDisplay.secondaryText && (
                          <div className="text-[10px] text-muted">{stockDisplay.secondaryText}</div>
                        )
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Unterer Teil: Einheiten-Umschalter (z. B. Kiste vs Flasche) + Touch +/- Buttons */}
              <div className="flex flex-col gap-2 pt-2 border-t border-line">
                {isDrinkGroup && (
                  <div className="flex flex-col divide-y divide-line" aria-label="Flaschengrößen">
                    {members.map((m) => {
                      const mUnit = getSelectedUnit(m);
                      const mAmount = cart[m.id]?.amount || 0;
                      const mSub = m.subUnit && mUnit.toLowerCase() === m.subUnit.toLowerCase();
                      const mMax = getMaxAllowedForModeInUnit(m, mode, mUnit);
                      const mMaxReached =
                        (mode === 'withdraw' || mode === 'return') && mAmount >= mMax;
                      const sizeLabel = m.litersPerBottle
                        ? formatLiters(m.litersPerBottle)
                        : m.name.replace(m.drinkGroupName || '', '').trim() || m.name;
                      return (
                        <div
                          key={m.id}
                          className="flex flex-wrap items-center gap-x-2 gap-y-1.5 py-2 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-[3.5rem]">
                            <div className="font-bold text-sm text-fg">{sizeLabel}</div>
                            <div
                              className={`text-[11px] ${m.quantity <= 0 ? 'text-no' : 'text-muted'}`}
                            >
                              {formatStockDisplay(m).primaryText}
                            </div>
                          </div>
                          {m.subUnit && m.subUnitsPerUnit ? (
                            <div className="flex items-center bg-page p-0.5 rounded-lg border border-line text-[11px]">
                              <button
                                type="button"
                                onClick={() => handleUnitSwitch(m, m.unit)}
                                className={`px-2 py-1 rounded-md font-medium transition cursor-pointer ${
                                  !mSub
                                    ? 'bg-accent-500 text-on-accent font-semibold'
                                    : 'text-muted hover:text-fg'
                                }`}
                              >
                                {m.unit}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUnitSwitch(m, m.subUnit!)}
                                className={`px-2 py-1 rounded-md font-medium transition cursor-pointer ${
                                  mSub
                                    ? 'bg-accent-500 text-on-accent font-semibold'
                                    : 'text-muted hover:text-fg'
                                }`}
                              >
                                {m.subUnit}
                              </button>
                            </div>
                          ) : null}
                          <div className="flex items-center gap-1.5 ml-auto">
                            <button
                              type="button"
                              onClick={() => adjustCartAmount(m, -1)}
                              disabled={mAmount <= 0}
                              className="w-9 h-9 rounded-lg bg-raised disabled:opacity-30 flex items-center justify-center text-fg font-bold transition cursor-pointer"
                              aria-label={`${sizeLabel} weniger`}
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={mAmount > 0 ? formatGermanNumber(mAmount) : ''}
                              placeholder="0"
                              aria-label={`Anzahl ${sizeLabel}`}
                              disabled={(mode === 'withdraw' || mode === 'return') && mMax <= 0}
                              onChange={(e) => setExactCartAmount(m, e.target.value)}
                              className={`w-12 h-9 text-center rounded-lg border font-bold text-sm focus:outline-none disabled:opacity-40 ${
                                mAmount > 0
                                  ? 'bg-accent-500/15 border-accent-500 text-fg'
                                  : 'bg-page border-line text-muted'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => adjustCartAmount(m, 1)}
                              disabled={mMaxReached}
                              className="w-9 h-9 rounded-lg bg-accent-500 hover:bg-accent-400 disabled:opacity-30 text-on-accent flex items-center justify-center font-bold transition cursor-pointer"
                              aria-label={`${sizeLabel} mehr`}
                            >
                              <Plus className="w-4 h-4 stroke-[2.5]" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {/* Interaktive Füllstands-Ampel für Gewürze & Schüttgut */}
                {item.unitProfile === 'spice_bulk' && (
                  <div className="w-full bg-page p-2.5 rounded-lg border border-line space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-fg font-medium flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-no/90" />
                        <span>Offene Dose (Anbruch-Füllstand):</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                          item.openPackLevel
                            ? SPICE_FILL_CONFIG[item.openPackLevel].badgeClass
                            : 'bg-raised text-muted'
                        }`}
                      >
                        {item.openPackLevel
                          ? SPICE_FILL_CONFIG[item.openPackLevel].label
                          : 'Noch nicht erfasst'}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['full', 'half', 'low', 'empty'] as SpiceFillLevel[]).map((lvl) => {
                        const cfg = SPICE_FILL_CONFIG[lvl];
                        const isActive = item.openPackLevel === lvl;
                        return (
                          <button
                            key={lvl}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateItemSpiceLevel?.(item.id, lvl);
                            }}
                            className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer border ${
                              isActive
                                ? `${cfg.badgeClass} ring-1 ring-white/30`
                                : 'bg-panel border-line text-muted hover:text-fg hover:bg-raised'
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

                {!isDrinkGroup && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* Einheiten-Wahl falls Gebinde vorhanden */}
                    {item.unitProfile === 'spice_bulk' ? (
                      <span className="text-xs text-muted">
                        Vorrat:{' '}
                        <strong className="text-fg">Ganze {pluralizeUnit(item.unit, 2)}</strong>
                      </span>
                    ) : item.subUnit && item.subUnitsPerUnit ? (
                      <div className="flex items-center bg-page p-0.5 rounded-lg border border-line text-xs">
                        <button
                          type="button"
                          onClick={() => handleUnitSwitch(item, item.unit)}
                          className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                            !isSubUnitActive
                              ? 'bg-accent-500 text-on-accent font-semibold'
                              : 'text-muted hover:text-fg'
                          }`}
                        >
                          {item.unit} ({item.subUnitsPerUnit})
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUnitSwitch(item, item.subUnit!)}
                          className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                            isSubUnitActive
                              ? 'bg-accent-500 text-on-accent font-semibold'
                              : 'text-muted hover:text-fg'
                          }`}
                        >
                          Einzel-{item.subUnit}
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted">
                        Einheit: <strong className="text-fg">{item.unit}</strong>
                        {item.allowFractions ? ' (auch ½ möglich)' : ''}
                      </span>
                    )}

                    {/* Große +/- Bedienelemente */}
                    <div className="flex items-center gap-1.5 ml-auto">
                      <button
                        type="button"
                        onClick={() => adjustCartAmount(item, -1)}
                        disabled={inCartAmount <= 0}
                        className="w-9 h-9 rounded-lg bg-raised hover:bg-raised disabled:opacity-30 flex items-center justify-center text-fg font-bold transition cursor-pointer"
                        title="-1"
                      >
                        <Minus className="w-4 h-4" />
                      </button>

                      <input
                        type="text"
                        inputMode="decimal"
                        value={inCartAmount > 0 ? formatGermanNumber(inCartAmount) : ''}
                        placeholder="0"
                        disabled={
                          (mode === 'withdraw' || mode === 'return') && maxAllowedInUnit <= 0
                        }
                        onChange={(e) => setExactCartAmount(item, e.target.value)}
                        className={`w-14 h-9 text-center rounded-lg border font-bold text-sm focus:outline-none disabled:opacity-40 ${
                          inCartAmount > 0
                            ? 'bg-accent-500/15 border-accent-500 text-fg'
                            : 'bg-page border-line text-muted'
                        }`}
                      />

                      {/* +½ Button für angebrochene Rollen / Packungen / Kisten */}
                      {item.allowFractions && !isSubUnitActive && (
                        <button
                          type="button"
                          onClick={() => adjustCartAmount(item, 0.5)}
                          disabled={isMaxReached}
                          className="h-9 px-2.5 rounded-lg bg-raised hover:bg-raised disabled:opacity-30 text-fg font-semibold text-xs transition cursor-pointer"
                          title="Halbe Einheit hinzufügen (+0,5)"
                        >
                          +½
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => adjustCartAmount(item, 1)}
                        disabled={isMaxReached}
                        className="w-9 h-9 rounded-lg bg-accent-500 hover:bg-accent-400 disabled:opacity-30 text-on-accent flex items-center justify-center font-bold transition cursor-pointer"
                        title="+1"
                      >
                        <Plus className="w-4 h-4 stroke-[2.5]" />
                      </button>

                      {isSubUnitActive && (
                        <button
                          type="button"
                          onClick={() => adjustCartAmount(item, 5)}
                          disabled={isMaxReached}
                          className="h-9 px-2.5 rounded-lg bg-raised hover:bg-raised disabled:opacity-30 text-fg font-semibold text-xs transition cursor-pointer"
                          title="+5"
                        >
                          +5
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Aufklappbarer Kisten-Inhalt (Unterartikel auf demselben Stellplatz) */}
              {(() => {
                const subItems = subItemsByParentId[item.id] || [];
                if (subItems.length === 0) return null;
                const isBoxExpanded =
                  Boolean(expandedBoxIds[item.id]) ||
                  (Boolean(searchQuery.trim()) &&
                    subItems.some((s) => scoreItem(s, searchQuery) > 0));
                if (!isBoxExpanded) return null;

                return (
                  <div className="mt-1 pt-2.5 border-t border-warn bg-page rounded-lg p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-warn flex items-center gap-1.5">
                        <Box className="w-3.5 h-3.5 text-warn" />
                        <span>
                          Unterartikel in „{item.name}“ ({subItems.length})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSubItemsManagingParent(item)}
                        className="text-[11px] font-semibold text-fg hover:underline cursor-pointer"
                      >
                        + Unterartikel bearbeiten
                      </button>
                    </div>

                    <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
                      {subItems.map((sub) => {
                        const subUnit = getSelectedUnit(sub);
                        const subInCart = cart[sub.id]?.amount || 0;
                        const subMax = getMaxAllowedForModeInUnit(sub, mode, subUnit);
                        const subMaxReached =
                          (mode === 'withdraw' || mode === 'return') && subInCart >= subMax;

                        return (
                          <div
                            key={sub.id}
                            className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${
                              subInCart > 0
                                ? 'bg-accent-500/10 border-control'
                                : 'bg-panel border-line'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-fg truncate">
                                ↳ {sub.name}
                              </div>
                              <div className="text-[10px] text-muted">
                                Im Keller:{' '}
                                <strong className="text-ok">
                                  {formatStockDisplay(sub).primaryText}
                                </strong>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => adjustCartAmount(sub, -1)}
                                disabled={subInCart <= 0}
                                className="w-7 h-7 rounded-lg bg-raised hover:bg-raised disabled:opacity-30 flex items-center justify-center text-fg text-xs font-bold cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={subInCart > 0 ? formatGermanNumber(subInCart) : ''}
                                placeholder="0"
                                onChange={(e) => setExactCartAmount(sub, e.target.value)}
                                className="w-10 h-7 text-center rounded-lg bg-page border border-control text-xs font-bold text-fg"
                              />
                              <button
                                type="button"
                                onClick={() => adjustCartAmount(sub, 1)}
                                disabled={subMaxReached}
                                className="w-7 h-7 rounded-lg bg-accent-500 hover:bg-accent-400 disabled:opacity-30 text-on-accent flex items-center justify-center text-xs font-bold cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>
    </div>
  );
};
