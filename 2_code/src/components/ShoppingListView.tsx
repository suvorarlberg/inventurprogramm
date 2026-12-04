import React, { useState, useMemo } from 'react';
import {
  ShoppingCart,
  Copy,
  Check,
  PackagePlus,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Clock,
} from 'lucide-react';
import { BookingMode, CartEntry, InventoryItem } from '../types';
import {
  formatEnteredAmount,
  formatExpiryDate,
  formatGermanNumber,
  formatStockDisplay,
  getDaysUntilExpiry,
  getExpiryStatus,
  isItemLowStock,
  pluralizeUnit,
  roundStock,
  SPICE_FILL_CONFIG,
} from '../utils/units';

interface ShoppingListViewProps {
  items: InventoryItem[];
  onExecuteBooking: (params: {
    mode: BookingMode;
    entries: CartEntry[];
    personName?: string;
    eventName?: string;
    note?: string;
  }) => void;
  canRestock?: boolean;
}

export const ShoppingListView: React.FC<ShoppingListViewProps> = ({
  items,
  onExecuteBooking,
  canRestock = true,
}) => {
  const [includeTargetRefill, setIncludeTargetRefill] = useState(false);
  const [customOrderAmounts, setCustomOrderAmounts] = useState<Record<string, number>>({});
  const [copied, setCopied] = useState(false);
  const [bookedBanner, setBookedBanner] = useState<string | null>(null);

  const shoppingItems = useMemo(() => {
    return items
      .filter((item) => {
        if (isItemLowStock(item)) return true;
        if (includeTargetRefill && item.targetStock && item.quantity < item.targetStock) {
          return true;
        }
        return false;
      })
      .map((item) => {
        const target =
          item.targetStock && item.targetStock > item.minStock
            ? item.targetStock
            : Math.max(1, item.minStock);
        const suggested = Math.max(1, Math.ceil(roundStock(target - item.quantity)));
        const orderAmount =
          customOrderAmounts[item.id] !== undefined ? customOrderAmounts[item.id] : suggested;

        return {
          item,
          isCritical: isItemLowStock(item),
          suggestedAmount: suggested,
          orderAmount,
        };
      });
  }, [items, includeTargetRefill, customOrderAmounts]);

  function handleCopyShoppingList() {
    if (shoppingItems.length === 0) return;
    const lines = shoppingItems
      .filter((s) => s.orderAmount > 0)
      .map(
        (s) =>
          `- ${formatGermanNumber(s.orderAmount)} ${pluralizeUnit(s.item.unit, s.orderAmount)} ${
            s.item.name
          } (Aktuell: ${formatStockDisplay(s.item).primaryText})`,
      );

    const text = `Einkaufsliste Vereinskeller (${new Date().toLocaleDateString('de-DE')}):\n${lines.join('\n')}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  }

  function handleBookRestockFromList() {
    const entries: CartEntry[] = shoppingItems
      .filter((s) => s.orderAmount > 0)
      .map((s) => ({
        itemId: s.item.id,
        amount: s.orderAmount,
        unit: s.item.unit,
      }));

    if (entries.length === 0) return;

    onExecuteBooking({
      mode: 'restock',
      entries,
      eventName: 'Nachbestellung / Einkaufsliste',
      note: 'Direkt aus der automatischen Einkaufsliste eingebucht',
    });

    setCustomOrderAmounts({});
    setBookedBanner(`${entries.length} Position(en) wurden als Einkauf in den Keller eingebucht!`);
    setTimeout(() => setBookedBanner(null), 4500);
  }

  return (
    <div className="space-y-4 pb-16">
      {bookedBanner && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-accent-500/20 border border-ok text-ok">
          <CheckCircle2 className="w-5 h-5 text-ok shrink-0" />
          <span className="text-sm font-medium">{bookedBanner}</span>
        </div>
      )}

      <div className="bg-panel border border-line rounded-lg p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-fg text-base sm:text-lg flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-warn" />
              <span>Mindestbestand-Warnung & Automatische Einkaufsliste</span>
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Zeigt alle Artikel, die unter den Mindestbestand gefallen sind. Du kannst die Liste
              direkt für WhatsApp kopieren oder nach dem Einkauf mit 1 Klick einbuchen.
            </p>
          </div>

          <label className="flex items-center gap-2 text-xs text-fg bg-page px-3 py-2 rounded-lg border border-line cursor-pointer self-start sm:self-auto">
            <input
              type="checkbox"
              checked={includeTargetRefill}
              onChange={(e) => setIncludeTargetRefill(e.target.checked)}
              className="rounded accent-accent-500"
            />
            <span>Auch Artikel unter Soll-Bestand anzeigen</span>
          </label>
        </div>

        {shoppingItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={handleCopyShoppingList}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-raised hover:bg-raised text-fg text-xs sm:text-sm font-semibold border border-control transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-ok" />
                  <span className="text-ok">Für WhatsApp kopiert!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-fg" />
                  <span>Einkaufsliste kopieren (WhatsApp / Notiz)</span>
                </>
              )}
            </button>

            {canRestock && (
              <button
                type="button"
                onClick={handleBookRestockFromList}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                <PackagePlus className="w-4 h-4 stroke-[2.5]" />
                <span>Alles als eingekauft in den Keller buchen</span>
              </button>
            )}
          </div>
        )}
      </div>

      {shoppingItems.length === 0 ? (
        <div className="bg-panel border border-line rounded-lg p-8 text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 text-ok mx-auto" />
          <h3 className="font-bold text-fg text-base">Alles bestens gefüllt!</h3>
          <p className="text-xs text-muted">
            Aktuell liegt kein Artikel im Vereinskeller unter dem festgelegten Mindestbestand.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {shoppingItems.map(({ item, isCritical, orderAmount }) => {
            const display = formatStockDisplay(item);
            return (
              <div
                key={item.id}
                className={`p-4 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isCritical ? 'bg-panel border-warn' : 'bg-panel border-line'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-fg text-sm sm:text-base">{item.name}</span>
                    {item.unitProfile === 'spice_bulk' && (
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          item.openPackLevel
                            ? SPICE_FILL_CONFIG[item.openPackLevel].badgeClass
                            : 'bg-raised text-fg border-control'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            item.openPackLevel
                              ? SPICE_FILL_CONFIG[item.openPackLevel].dotClass
                              : 'bg-control'
                          }`}
                        />
                        <span>
                          {item.openPackLevel
                            ? `Anbruch: ${SPICE_FILL_CONFIG[item.openPackLevel].short}`
                            : 'Anbruch: Keine Angabe'}
                        </span>
                      </span>
                    )}
                    {isCritical && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-warn/20 text-warn border border-warn">
                        <AlertTriangle className="w-3 h-3" />
                        {item.unitProfile === 'spice_bulk'
                          ? 'Nachkauf empfohlen'
                          : `Unter Mindestbestand (${formatGermanNumber(item.minStock)} ${item.unit})`}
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
                              <AlertTriangle className="w-3 h-3 text-no" />
                              MHD abgelaufen ({formatted})
                            </span>
                          );
                        }
                        if (status === 'warning') {
                          return (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-warn/20 text-warn border border-warn">
                              <Clock className="w-3 h-3 text-warn" />
                              MHD {days === 0 ? 'heute' : days === 1 ? 'morgen' : `in ${days} T.`} (
                              {formatted})
                            </span>
                          );
                        }
                        return (
                          <span className="inline-flex items-center gap-1 text-[10px] text-fg px-2 py-0.5 rounded-full bg-panel border border-control">
                            <Calendar className="w-3 h-3 text-muted" />
                            MHD: {formatted}
                          </span>
                        );
                      })()}
                  </div>
                  <p className="text-xs text-muted">
                    Aktuell im Keller: <strong className="text-no">{display.primaryText}</strong>
                    {item.targetStock ? ` • Zielbestand: ${item.targetStock} ${item.unit}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  <span className="text-xs text-muted">Nachkaufen:</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={orderAmount}
                    onChange={(e) => {
                      const val = Math.max(0, parseFloat(e.target.value) || 0);
                      setCustomOrderAmounts((prev) => ({
                        ...prev,
                        [item.id]: val,
                      }));
                    }}
                    className="w-16 bg-page border border-control rounded-lg px-2.5 py-1.5 text-right font-bold text-sm text-fg"
                  />
                  <span className="text-xs font-semibold text-fg min-w-[55px]">
                    {pluralizeUnit(item.unit, orderAmount)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
