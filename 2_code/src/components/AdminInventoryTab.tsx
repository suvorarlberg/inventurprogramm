import React from 'react';
import { Plus, Edit3, Check, AlertTriangle, Calendar, Clock } from 'lucide-react';
import {
  formatExpiryDate,
  formatStockDisplay,
  getDaysUntilExpiry,
  getExpiryStatus,
} from '../utils/units';
import type { AdminState } from './AdminView.state';

/** Admin-Bereich „inventory“, aus AdminView.tsx herausgelöst. */
export const AdminInventoryTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const {
    activeCategories,
    counts,
    handleSaveInventoryCounts,
    inventoryNote,
    items,
    resetItemForm,
    setAdminSubTab,
    setCounts,
    setInventoryNote,
    startEditItem,
  } = s;

  return (
    <div className="bg-panel border border-line rounded-lg p-4 sm:p-5 space-y-4 no-print">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <h3 className="font-bold text-fg text-base sm:text-lg">
            Erstinventur & Bestands-Schnellzählung
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Trage hier für alle Artikel im Keller den gezählten Ist-Bestand ein (auch angebrochene
            Kisten / Einzelflaschen). Mit einem Klick unten werden alle Bestände gespeichert.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetItemForm();
            setAdminSubTab('items');
          }}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-raised hover:bg-raised text-fg text-xs font-semibold border border-control self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Artikel / Kategorie hinzufügen</span>
        </button>
      </div>

      <div className="space-y-4">
        {activeCategories.map((cat) => {
          const catItems = items.filter((i) => i.category === cat.id);
          if (catItems.length === 0) return null;

          return (
            <div key={cat.id} className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-fg px-1">
                {cat.label}
              </h4>
              <div className="space-y-2">
                {catItems.map((item) => {
                  const entry = counts[item.id] || {
                    main: String(item.quantity),
                    sub: '0',
                  };

                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-lg bg-page border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-fg">{item.name}</span>
                          <button
                            type="button"
                            onClick={() => startEditItem(item)}
                            className="text-xs text-muted hover:text-fg cursor-pointer"
                            title="Artikeldetails bearbeiten"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5">
                          <p className="text-xs text-muted">
                            Bisheriger Soll-Bestand:{' '}
                            <strong className="text-fg">
                              {formatStockDisplay(item).primaryText}
                            </strong>
                            {item.location ? ` • ${item.location}` : ''}
                          </p>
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
                                    {days === 0
                                      ? 'heute'
                                      : days === 1
                                        ? 'morgen'
                                        : `in ${days} T.`}{' '}
                                    ({formatted})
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
                      </div>

                      <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                        <div className="flex items-center gap-1.5 bg-panel border border-control rounded-lg px-2.5 py-1.5">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={entry.main}
                            onChange={(e) =>
                              setCounts((prev) => ({
                                ...prev,
                                [item.id]: { ...entry, main: e.target.value },
                              }))
                            }
                            className="w-16 text-right font-bold text-sm text-fg bg-transparent focus:outline-none"
                          />
                          <span className="text-xs font-medium text-fg">{item.unit}</span>
                        </div>

                        {item.subUnit && item.subUnitsPerUnit && (
                          <div className="flex items-center gap-1.5 bg-panel border border-control rounded-lg px-2.5 py-1.5">
                            <span className="text-xs text-muted">+</span>
                            <input
                              type="number"
                              min="0"
                              max={item.subUnitsPerUnit - 1}
                              value={entry.sub}
                              onChange={(e) =>
                                setCounts((prev) => ({
                                  ...prev,
                                  [item.id]: { ...entry, sub: e.target.value },
                                }))
                              }
                              className="w-12 text-right font-bold text-sm text-fg bg-transparent focus:outline-none"
                            />
                            <span className="text-xs font-medium text-warn">{item.subUnit}</span>
                          </div>
                        )}

                        {/* MHD Eingabefeld direkt in der Erstinventur-Zeile */}
                        <div
                          className="flex items-center gap-1.5 bg-panel border border-control rounded-lg px-2.5 py-1.5"
                          title="Ablaufdatum / Mindesthaltbarkeitsdatum (optional)"
                        >
                          <Calendar className="w-3.5 h-3.5 text-fg shrink-0" />
                          <span className="text-xs font-semibold text-fg">MHD:</span>
                          <input
                            type="date"
                            value={entry.expiryDate || ''}
                            onChange={(e) =>
                              setCounts((prev) => ({
                                ...prev,
                                [item.id]: { ...entry, expiryDate: e.target.value },
                              }))
                            }
                            className="bg-transparent text-xs text-fg focus:outline-none [color-scheme:dark] cursor-pointer"
                          />
                          {entry.expiryDate && (
                            <button
                              type="button"
                              onClick={() =>
                                setCounts((prev) => ({
                                  ...prev,
                                  [item.id]: { ...entry, expiryDate: '' },
                                }))
                              }
                              className="text-xs text-muted hover:text-no cursor-pointer ml-0.5"
                              title="MHD entfernen"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-line">
        <input
          type="text"
          value={inventoryNote}
          onChange={(e) => setInventoryNote(e.target.value)}
          placeholder="Bemerkung zur Inventur (z. B. Erstinventur Oktober)"
          className="flex-1 px-3.5 py-2.5 rounded-lg bg-page border border-control text-xs sm:text-sm text-fg"
        />
        <button
          type="button"
          onClick={handleSaveInventoryCounts}
          className="flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-sm cursor-pointer"
        >
          <Check className="w-5 h-5 stroke-[2.5]" />
          <span>Inventur-Bestände jetzt übernehmen & speichern</span>
        </button>
      </div>
    </div>
  );
};
