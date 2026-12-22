import React, { useEffect, useRef } from 'react';
import { Calendar, Check, ChevronLeft, ChevronRight, Trash2, User, X } from 'lucide-react';
import { formatEnteredAmount, formatStockDisplay } from '../utils/units';
import { shortageReasons } from '../logic/reservations';
import { litersOfItem, formatLiters } from '../logic/stock';
import type { OpenBookingViewState } from './OpenBookingView.state';

/**
 * Abschluss einer Buchung: Auswahl, Name, Zweck und der Knopf zum Buchen.
 * Auf Tablet und Laptop steht er fest rechts neben der Liste, am Handy als zweiter Schritt.
 */
export const BookingCheckout: React.FC<{
  s: OpenBookingViewState;
  /** Am Handy: zurück zur Auswahl */
  onBack?: () => void;
}> = ({ s, onBack }) => {
  const {
    cartEntries,
    eventName,
    filteredMemberSuggestions,
    handleConfirmCartBooking,
    items,
    mode,
    modeConfig,
    nameError,
    nameErrorMessage,
    personInputRef,
    personName,
    reservationConflicts,
    setCart,
    setEventName,
    setNameError,
    setNameErrorMessage,
    setPersonName,
    setShowMemberDropdown,
    showMemberDropdown,
  } = s;

  const reservedEvents = [
    ...new Set(reservationConflicts.flatMap((c) => c.reservedBy.map((r) => r.name))),
  ];

  // Neuer Hinweis auf eine Reservierung: in einem niedrigen Fenster sonst leicht zu übersehen
  const conflictRef = useRef<HTMLDivElement>(null);
  const hasConflict = reservationConflicts.length > 0;
  useEffect(() => {
    if (hasConflict) conflictRef.current?.scrollIntoView({ block: 'nearest' });
  }, [hasConflict]);

  const title = { withdraw: 'Entnahme', return: 'Rückgabe', restock: 'Befüllen' }[mode];

  return (
    <div
      className="flex flex-col gap-4"
      onMouseDown={(e) => {
        // Das Namensfeld behält beim Klick auf einen Knopf den Fokus. Sonst klappt die Namensliste
        // während des Klicks zu, der Knopf rutscht weg und der Klick geht verloren.
        if ((e.target as Element).closest('button')) e.preventDefault();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Zurück zur Auswahl"
              className="min-h-11 min-w-11 -ml-2 flex items-center justify-center rounded-lg text-fg hover:bg-raised cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
          <div>
            <h2 className="font-bold text-fg text-lg leading-tight">
              {title} {onBack ? 'abschließen' : ''}
            </h2>
            <p className="text-xs text-muted">
              {cartEntries.length === 0
                ? 'Noch nichts ausgewählt'
                : `${cartEntries.length} Artikel ausgewählt`}
            </p>
          </div>
        </div>
        {cartEntries.length > 0 && (
          <button
            type="button"
            onClick={() => setCart({})}
            className="min-h-11 flex items-center gap-1 px-2 text-sm text-muted hover:text-no cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Leeren
          </button>
        )}
      </div>

      {cartEntries.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-4 text-sm text-muted">
          Wähle links mit + die Artikel aus. Sie erscheinen dann hier.
        </p>
      ) : (
        <ul className="rounded-lg border border-line divide-y divide-line">
          {cartEntries.map((entry) => {
            const item = items.find((i) => i.id === entry.itemId);
            if (!item) return null;
            const primary =
              item.subUnit && entry.unit === item.subUnit && item.subUnitsPerUnit
                ? entry.amount / item.subUnitsPerUnit
                : entry.amount;
            const liters = litersOfItem(item, primary);
            return (
              <li
                key={entry.itemId}
                className="flex items-center justify-between gap-2 px-3 py-2.5"
              >
                <span className="min-w-0 text-sm text-fg truncate">{item.name}</span>
                <span className="flex items-center gap-1 shrink-0">
                  <strong className="text-sm text-fg">
                    {formatEnteredAmount(entry.amount, entry.unit)}
                    {liters > 0 ? ` · ${formatLiters(liters)}` : ''}
                  </strong>
                  <button
                    type="button"
                    aria-label={`${item.name} entfernen`}
                    onClick={() =>
                      setCart((prev) => {
                        const next = { ...prev };
                        delete next[entry.itemId];
                        return next;
                      })
                    }
                    className="min-h-9 min-w-9 flex items-center justify-center rounded-lg text-muted hover:text-no cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <div>
        <label htmlFor="booking-person" className="block text-xs font-semibold text-muted mb-1">
          Name{mode === 'withdraw' ? ' *' : ''}
        </label>
        <div className="relative">
          <User
            className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${nameError ? 'text-no' : 'text-muted'}`}
            aria-hidden="true"
          />
          <input
            id="booking-person"
            ref={personInputRef}
            type="text"
            required={mode === 'withdraw'}
            value={personName}
            autoComplete="off"
            onFocus={() => setShowMemberDropdown(true)}
            onBlur={() => {
              setTimeout(() => setShowMemberDropdown(false), 150);
            }}
            onChange={(e) => {
              setPersonName(e.target.value);
              setShowMemberDropdown(true);
              if (e.target.value.trim()) {
                setNameError(false);
                setNameErrorMessage('');
              }
            }}
            placeholder="Dein Name"
            className={`w-full min-h-11 pl-9 pr-3 rounded-lg bg-page border text-base text-fg placeholder:text-muted focus:outline-none ${
              nameError ? 'border-no ring-2 ring-no' : 'border-control focus:border-fg'
            }`}
          />
        </div>
        {showMemberDropdown && filteredMemberSuggestions.length > 0 && (
          // Im Fluss statt darüber, damit die Liste keine Felder und Knöpfe verdeckt
          <div className="mt-1 max-h-48 overflow-y-auto rounded-lg bg-panel border border-control divide-y divide-line">
            {filteredMemberSuggestions.map((member) => {
              const isSelected = member.toLowerCase() === personName.trim().toLowerCase();
              return (
                <button
                  key={member}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setPersonName(member);
                    setNameError(false);
                    setNameErrorMessage('');
                    setShowMemberDropdown(false);
                  }}
                  className={`w-full min-h-11 text-left px-3 text-sm flex items-center justify-between cursor-pointer ${
                    isSelected
                      ? 'bg-accent-500/20 text-fg font-semibold'
                      : 'text-fg hover:bg-raised'
                  }`}
                >
                  <span>{member}</span>
                  {isSelected && <Check className="w-4 h-4" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        )}
        {nameError && (
          <p className="mt-1 text-xs text-no font-medium" role="alert">
            {nameErrorMessage || 'Bitte gib deinen Namen ein. Bei der Entnahme ist er Pflicht.'}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="booking-event" className="block text-xs font-semibold text-muted mb-1">
          Zweck / Event
        </label>
        <div className="relative">
          <Calendar
            className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            id="booking-event"
            type="text"
            value={eventName}
            onChange={(e) => setEventName(e.target.value)}
            autoComplete="off"
            placeholder="z. B. Sommerfest"
            className="w-full min-h-11 pl-9 pr-3 rounded-lg bg-page border border-control text-base text-fg placeholder:text-muted focus:border-fg focus:outline-none"
          />
        </div>
      </div>

      {reservationConflicts.length > 0 && (
        <div
          ref={conflictRef}
          role="alert"
          className="scroll-mb-24 flex flex-col gap-3 rounded-lg border border-no p-3 text-sm"
        >
          {reservationConflicts.map((conflict) => (
            <div key={conflict.item.id}>
              <strong className="text-fg">{conflict.item.name}</strong>
              {shortageReasons(conflict).map((reason, index) => (
                <p key={index} className="text-no">
                  {reason}
                </p>
              ))}
              {conflict.available > 0 && (
                <p className="text-muted">
                  Noch frei: {formatStockDisplay(conflict.item, conflict.available).primaryText}
                </p>
              )}
            </div>
          ))}
          <p className="text-muted">Reserviertes kannst du nur für das genannte Event entnehmen:</p>
          {reservedEvents.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setEventName(name)}
              className="min-h-11 rounded-lg border border-control px-3 text-left font-semibold text-fg hover:bg-raised cursor-pointer wrap-anywhere"
            >
              Für „{name}“ entnehmen
            </button>
          ))}
        </div>
      )}

      {/* Der Knopf bleibt immer sichtbar, auch wenn der Rest nicht ins Fenster passt */}
      <div
        className={`sticky bottom-0 z-10 border-t border-line pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] ${
          onBack ? '-mx-3 bg-page px-3 sm:-mx-6 sm:px-6' : '-mx-5 bg-panel px-5'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setShowMemberDropdown(false);
            handleConfirmCartBooking();
          }}
          disabled={cartEntries.length === 0}
          className={`w-full min-h-12 flex items-center justify-center gap-2 rounded-lg font-bold text-base cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${modeConfig.buttonClass}`}
        >
          <Check className="w-5 h-5" aria-hidden="true" />
          {modeConfig.actionText}
          {cartEntries.length > 0 ? ` (${cartEntries.length})` : ''}
        </button>
      </div>
    </div>
  );
};

/** Schmale Leiste am Handy: zeigt die Auswahl und führt zum zweiten Schritt */
export const BookingNextBar: React.FC<{ s: OpenBookingViewState; onNext: () => void }> = ({
  s,
  onNext,
}) => {
  const { cartEntries, items } = s;
  const names = cartEntries
    .map((e) => items.find((i) => i.id === e.itemId)?.name)
    .filter(Boolean)
    .join(', ');
  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-panel border-t border-control px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] no-print">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="font-bold text-fg text-[15px]">
            {cartEntries.length} Artikel ausgewählt
          </div>
          <div className="text-xs text-muted truncate">{names}</div>
        </div>
        <button
          type="button"
          onClick={onNext}
          className="min-h-12 flex items-center gap-1 px-5 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent font-bold text-base cursor-pointer shrink-0"
        >
          Weiter
          <ChevronRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
