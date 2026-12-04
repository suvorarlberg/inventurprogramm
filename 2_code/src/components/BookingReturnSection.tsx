import React from 'react';
import { Check, RotateCcw, ChevronRight } from 'lucide-react';
import { formatEnteredAmount, formatGermanNumber, roundStock } from '../utils/units';
import type { OpenBookingViewState } from './OpenBookingView.state';
import { openQuantityOfLine } from '../logic/inventory';

/** Teil von OpenBookingView, aus OpenBookingView.tsx herausgelöst. */
export const BookingReturnSection: React.FC<{ s: OpenBookingViewState }> = ({ s }) => {
  const {
    activeReturnTx,
    getMaxReturnInUnit,
    handleConfirmEventReturn,
    initEventReturn,
    items,
    recentWithdrawals,
    returnAmounts,
    setActiveReturnTxId,
    setReturnAmounts,
    showWarningBanner,
  } = s;

  return (
    <div className="bg-panel border border-control rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <RotateCcw className="w-5 h-5 text-fg" />
          <h2 className="font-semibold text-fg text-sm sm:text-base">
            Event- & Ausleih-Rückgabe (Reste nach Veranstaltung einbuchen)
          </h2>
        </div>
        {activeReturnTx && (
          <button
            onClick={() => setActiveReturnTxId(null)}
            className="text-xs text-muted hover:text-fg underline cursor-pointer"
          >
            Zurück zur Übersicht
          </button>
        )}
      </div>

      {!activeReturnTx ? (
        recentWithdrawals.length === 0 ? (
          <p className="text-xs text-muted">
            Aktuell gibt es keine offenen Entnahmen. Du kannst nur Artikel zurückgeben, die zuvor
            entnommen wurden. Neues / zusätzliches Inventar kannst du jederzeit über „Befüllen /
            Einkauf“ hinzufügen.
          </p>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-fg">
              Tippe auf eine frühere Entnahme, um direkt einzutragen, was davon übrig geblieben oder
              zurückgebracht wurde:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {recentWithdrawals.map((tx) => (
                <button
                  key={tx.id}
                  onClick={() => initEventReturn(tx.id)}
                  className="flex items-center justify-between p-3 rounded-lg bg-raised hover:bg-raised border border-control hover:border-control text-left transition cursor-pointer group"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-fg truncate">
                        {tx.eventName || 'Entnahme'}
                      </span>
                      {tx.personName && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-raised text-fg">
                          {tx.personName}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted mt-0.5 truncate">
                      {new Date(tx.timestamp).toLocaleDateString('de-DE', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      • {tx.items.length} Position(en)
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted group-hover:text-fg shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )
      ) : (
        /* Aktiver Event-Rückgabe-Assistent */
        <div className="space-y-4 pt-2 border-t border-line">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-accent-500/10 border border-control rounded-lg p-3">
            <div>
              <span className="text-xs text-fg font-medium">Ausgewählte Entnahme:</span>
              <h3 className="font-bold text-fg text-sm sm:text-base">
                {activeReturnTx.eventName || 'Entnahme'}{' '}
                {activeReturnTx.personName ? `(${activeReturnTx.personName})` : ''}
              </h3>
            </div>
            <span className="text-xs text-muted">
              Vom {new Date(activeReturnTx.timestamp).toLocaleString('de-DE')}
            </span>
          </div>

          <div className="space-y-2.5">
            {activeReturnTx.items.map((line) => {
              const catalogItem = items.find((i) => i.id === line.itemId);
              const currentReturn = returnAmounts[line.itemId] || {
                amount: 0,
                unit: line.enteredUnit,
              };
              // Erledigte Positionen (zurück oder verbraucht) nicht mehr anbieten
              const openPrimary = openQuantityOfLine(activeReturnTx, line, catalogItem);
              if (openPrimary <= 0) return null;
              const alreadyRet = line.returnedQuantity || 0;
              const maxInCurrentUnit = catalogItem
                ? getMaxReturnInUnit(catalogItem, openPrimary, currentReturn.unit)
                : openPrimary;

              return (
                <div
                  key={line.itemId}
                  className="p-3 rounded-lg bg-page border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-fg">{line.itemName}</span>
                      {catalogItem?.isReturnable && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent-500/20 text-fg border border-control">
                          Leihgerät
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted mt-0.5">
                      Damals entnommen:{' '}
                      <strong className="text-fg">
                        {formatEnteredAmount(line.enteredAmount, line.enteredUnit)}
                      </strong>
                      {alreadyRet > 0 && catalogItem && (
                        <span className="text-ok ml-2">
                          (Bereits zurück: {formatGermanNumber(alreadyRet)} {catalogItem.unit})
                        </span>
                      )}
                      <span className="text-fg ml-2">
                        • Max. rückgebbar:{' '}
                        {formatEnteredAmount(maxInCurrentUnit, currentReturn.unit)}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Schnell-Buttons */}
                    <button
                      type="button"
                      onClick={() =>
                        setReturnAmounts((prev) => ({
                          ...prev,
                          [line.itemId]: { amount: 0, unit: currentReturn.unit },
                        }))
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                        currentReturn.amount === 0
                          ? 'bg-no/20 border-no text-no'
                          : 'bg-panel border-control text-muted hover:text-fg'
                      }`}
                    >
                      Verbraucht (0)
                    </button>

                    {catalogItem && (
                      <button
                        type="button"
                        onClick={() =>
                          setReturnAmounts((prev) => ({
                            ...prev,
                            [line.itemId]: {
                              amount: openPrimary,
                              unit: catalogItem.unit,
                            },
                          }))
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                          currentReturn.amount === openPrimary &&
                          currentReturn.unit === catalogItem.unit
                            ? 'bg-accent-500/20 border-ok text-ok'
                            : 'bg-panel border-control text-muted hover:text-fg'
                        }`}
                      >
                        Alles zurück ({formatGermanNumber(openPrimary)} {catalogItem.unit})
                      </button>
                    )}

                    {/* Manuelle Rückgabemenge + Einheit */}
                    <div className="flex items-center gap-1 bg-panel border border-control rounded-lg px-2 py-1">
                      <span className="text-xs text-muted">Zurück:</span>
                      <input
                        type="number"
                        min="0"
                        max={maxInCurrentUnit}
                        step="0.5"
                        value={currentReturn.amount}
                        onChange={(e) => {
                          const rawVal = Math.max(0, parseFloat(e.target.value) || 0);
                          const clampedVal = roundStock(Math.min(rawVal, maxInCurrentUnit));
                          if (rawVal > maxInCurrentUnit) {
                            showWarningBanner(
                              `Du kannst maximal die ausgeliehene Menge (${formatEnteredAmount(
                                maxInCurrentUnit,
                                currentReturn.unit,
                              )}) zurückgeben. Extra Inventar bitte über „Befüllen / Einkauf“ hinzufügen.`,
                            );
                          }
                          setReturnAmounts((prev) => ({
                            ...prev,
                            [line.itemId]: {
                              amount: clampedVal,
                              unit: currentReturn.unit,
                            },
                          }));
                        }}
                        className="w-16 bg-transparent text-right font-semibold text-sm text-fg focus:outline-none"
                      />
                      {catalogItem?.subUnit ? (
                        <select
                          value={currentReturn.unit}
                          onChange={(e) => {
                            const newUnit = e.target.value;
                            const newMax = getMaxReturnInUnit(catalogItem, openPrimary, newUnit);
                            setReturnAmounts((prev) => ({
                              ...prev,
                              [line.itemId]: {
                                amount: roundStock(Math.min(currentReturn.amount, newMax)),
                                unit: newUnit,
                              },
                            }));
                          }}
                          className="bg-raised text-xs text-fg rounded px-1.5 py-0.5 border border-control"
                        >
                          <option value={catalogItem.unit}>{catalogItem.unit}</option>
                          <option value={catalogItem.subUnit}>{catalogItem.subUnit}</option>
                        </select>
                      ) : (
                        <span className="text-xs text-fg">{currentReturn.unit}</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setActiveReturnTxId(null)}
              className="px-4 py-2.5 rounded-lg bg-raised hover:bg-raised text-fg text-sm font-medium cursor-pointer"
            >
              Abbrechen
            </button>
            <button
              type="button"
              onClick={handleConfirmEventReturn}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-sm cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>Rückgabe für dieses Event abschließen</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
