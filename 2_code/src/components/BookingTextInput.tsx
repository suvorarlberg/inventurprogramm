import React from 'react';
import { Sparkles, Check } from 'lucide-react';
import {
  formatStockDisplay,
  pluralizeUnit,
  roundStock,
  toPrimaryUnitQuantity,
} from '../utils/units';
import type { OpenBookingViewState } from './OpenBookingView.state';

/** Teil von OpenBookingView, aus OpenBookingView.tsx herausgelöst. */
export const BookingTextInput: React.FC<{ s: OpenBookingViewState }> = ({ s }) => {
  const {
    applyParsedItemsToCart,
    freeText,
    getMaxAllowedForModeInUnit,
    handleRunAiParser,
    isAiLoading,
    items,
    mode,
    parsedPreview,
    setFreeText,
    setParsedPreview,
    settings,
  } = s;

  return (
    <div className="bg-panel border border-line rounded-lg p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-fg text-base flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-warn" />
            <span>Textblock einfügen & automatisch erkennen</span>
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Füge einfach eine WhatsApp-Nachricht oder Liste ein. Mengen, Einheiten (z. B. Kisten,
            Flaschen, halbe Rollen) und Artikel werden automatisch erkannt.
          </p>
        </div>

        {/* Schnell-Beispiele zum Testen */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() =>
              setFreeText(
                'Fürs Sommerfest:\n3 Kisten Bier, 2 Kisten Cola, 6 Flaschen Wasser, 1,5 Rollen Gaffa-Tape, halbe Packung Servietten, 2x Bierzeltgarnitur',
              )
            }
            className="text-[11px] px-2.5 py-1 rounded-lg bg-raised hover:bg-raised text-fg border border-control cursor-pointer"
          >
            Beispiel-Text einfügen
          </button>
        </div>
      </div>

      <textarea
        value={freeText}
        onChange={(e) => setFreeText(e.target.value)}
        rows={4}
        placeholder="Beispiel: Fürs Sommerfest: 2 Kisten Bier, 5 Flaschen Cola, 1,5 Rollen Gaffa, 1x Kabeltrommel ..."
        className="w-full rounded-lg bg-page border border-control focus:border-fg focus:outline-none p-3.5 text-sm text-fg placeholder:text-muted"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted">
          Lokale Offline-Erkennung aktiv (funktioniert auch ohne Internet im Keller).
        </span>
        {settings.aiApiKey && (
          <button
            type="button"
            onClick={handleRunAiParser}
            disabled={isAiLoading || !freeText.trim()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-warn/20 hover:bg-warn/30 border border-warn text-warn text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isAiLoading ? 'KI analysiert...' : 'Zusätzlich mit KI prüfen'}</span>
          </button>
        )}
      </div>

      {/* Vorschau der erkannten Artikel */}
      {parsedPreview.length > 0 && (
        <div className="space-y-3 pt-3 border-t border-line">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Erkannte Positionen ({parsedPreview.filter((p) => p.matchedItem).length} von{' '}
            {parsedPreview.length} zugeordnet)
          </h4>

          <div className="space-y-2">
            {parsedPreview.map((entry, idx) => (
              <div
                key={idx}
                className={`p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                  entry.matchedItem ? 'bg-page border-line' : 'bg-warn/10 border-warn'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted italic">„{entry.rawSegment}“</span>
                  </div>
                  {/* Manuelle Artikel-Zuordnung per Dropdown möglich */}
                  <div className="flex items-center gap-2">
                    <select
                      value={entry.matchedItem?.id || ''}
                      onChange={(e) => {
                        const newItem = items.find((i) => i.id === e.target.value);
                        setParsedPreview((prev) =>
                          prev.map((p, i) =>
                            i === idx
                              ? {
                                  ...p,
                                  matchedItem: newItem,
                                  unit: newItem?.unit || p.unit,
                                  normalizedQuantity: newItem
                                    ? toPrimaryUnitQuantity(newItem, p.amount, newItem.unit)
                                    : p.amount,
                                }
                              : p,
                          ),
                        );
                      }}
                      className="bg-panel border border-control rounded-lg px-2.5 py-1 text-xs sm:text-sm font-medium text-fg"
                    >
                      <option value="">-- Artikel manuell wählen --</option>
                      {items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name} ({formatStockDisplay(it).primaryText})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {entry.matchedItem && (
                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <input
                      type="number"
                      min="0"
                      max={
                        mode === 'withdraw' || mode === 'return'
                          ? getMaxAllowedForModeInUnit(entry.matchedItem, mode, entry.unit)
                          : undefined
                      }
                      step="0.5"
                      value={entry.amount}
                      onChange={(e) => {
                        const rawVal = Math.max(0, parseFloat(e.target.value) || 0);
                        const maxAllowed =
                          mode === 'withdraw' || mode === 'return'
                            ? getMaxAllowedForModeInUnit(entry.matchedItem!, mode, entry.unit)
                            : Infinity;
                        const val = roundStock(Math.min(rawVal, maxAllowed));
                        setParsedPreview((prev) =>
                          prev.map((p, i) =>
                            i === idx
                              ? {
                                  ...p,
                                  amount: val,
                                  normalizedQuantity: p.matchedItem
                                    ? toPrimaryUnitQuantity(p.matchedItem, val, p.unit)
                                    : val,
                                }
                              : p,
                          ),
                        );
                      }}
                      className="w-16 bg-panel border border-control rounded-lg px-2 py-1 text-right text-sm font-bold text-fg"
                    />

                    {entry.matchedItem.subUnit ? (
                      <select
                        value={entry.unit}
                        onChange={(e) => {
                          const newU = e.target.value;
                          setParsedPreview((prev) =>
                            prev.map((p, i) =>
                              i === idx
                                ? {
                                    ...p,
                                    unit: newU,
                                    normalizedQuantity: p.matchedItem
                                      ? toPrimaryUnitQuantity(p.matchedItem, p.amount, newU)
                                      : p.amount,
                                  }
                                : p,
                            ),
                          );
                        }}
                        className="bg-panel border border-control rounded-lg px-2 py-1 text-xs text-fg font-medium"
                      >
                        <option value={entry.matchedItem.unit}>{entry.matchedItem.unit}</option>
                        <option value={entry.matchedItem.subUnit}>
                          {entry.matchedItem.subUnit}
                        </option>
                      </select>
                    ) : (
                      <span className="text-xs text-fg font-medium px-1">
                        {pluralizeUnit(entry.unit, entry.amount)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={applyParsedItemsToCart}
              disabled={!parsedPreview.some((p) => p.matchedItem && p.amount > 0)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-sm cursor-pointer disabled:opacity-40"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>Erkannte Artikel in Auswahl übernehmen</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
