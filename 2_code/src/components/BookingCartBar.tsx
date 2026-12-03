import React from 'react';
import { Check, User, Calendar, Trash2 } from 'lucide-react';
import { formatEnteredAmount } from '../utils/units';
import type { OpenBookingViewState } from './OpenBookingView.state';

/** Teil von OpenBookingView, aus OpenBookingView.tsx herausgelöst. */
export const BookingCartBar: React.FC<{ s: OpenBookingViewState }> = ({ s }) => {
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
    setCart,
    setEventName,
    setNameError,
    setNameErrorMessage,
    setPersonName,
    setShowMemberDropdown,
    showMemberDropdown,
  } = s;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-panel backdrop-blur-md border-t border-control p-3 sm:p-4 no-print">
      <div className="max-w-5xl mx-auto space-y-3">
        {/* Ausgewählte Artikel Chips */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="text-xs font-semibold text-muted shrink-0 mr-1">
              Auswahl ({cartEntries.length}):
            </span>
            {cartEntries.map((entry) => {
              const item = items.find((i) => i.id === entry.itemId);
              if (!item) return null;
              return (
                <span
                  key={entry.itemId}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-raised border border-control text-xs text-fg whitespace-nowrap"
                >
                  <strong className="text-fg">
                    {formatEnteredAmount(entry.amount, entry.unit)}
                  </strong>{' '}
                  {item.name}
                </span>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setCart({})}
            className="flex items-center gap-1 text-xs text-muted hover:text-no shrink-0 cursor-pointer"
            title="Auswahl leeren"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Leeren</span>
          </button>
        </div>

        {/* Angaben (Name Pflichtfeld bei Entnahme & Event/Zweck) + Buchungs-Button */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {/* Schnell-Chips für Event / Zweck */}
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="relative">
              {showMemberDropdown && filteredMemberSuggestions.length > 0 && (
                <div className="absolute bottom-full left-0 right-0 mb-1.5 max-h-48 overflow-y-auto rounded-lg bg-panel border border-control z-50 divide-y divide-line">
                  <div className="px-3 py-1.5 text-[11px] font-semibold text-muted bg-page sticky top-0">
                    Berechtigte Personen ({filteredMemberSuggestions.length}):
                  </div>
                  {filteredMemberSuggestions.map((member) => {
                    const isSelected = member.toLowerCase() === personName.trim().toLowerCase();
                    return (
                      <button
                        key={member}
                        type="button"
                        onMouseDown={(e) => {
                          // Verhindert, dass onBlur vor dem Klick feuert
                          e.preventDefault();
                          setPersonName(member);
                          setNameError(false);
                          setNameErrorMessage('');
                          setShowMemberDropdown(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs sm:text-sm flex items-center justify-between transition cursor-pointer ${
                          isSelected
                            ? 'bg-accent-500/20 text-fg font-semibold'
                            : 'text-fg hover:bg-raised'
                        }`}
                      >
                        <span>{member}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-fg" />}
                      </button>
                    );
                  })}
                </div>
              )}

              <User
                className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${
                  nameError ? 'text-no' : 'text-muted'
                }`}
              />
              <input
                ref={personInputRef}
                type="text"
                required={mode === 'withdraw'}
                value={personName}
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
                className={`w-full pl-9 pr-3 py-2 rounded-lg bg-page border text-xs sm:text-sm text-fg placeholder:text-muted focus:outline-none ${
                  nameError
                    ? 'border-no ring-2 ring-no focus:border-no'
                    : 'border-control focus:border-fg'
                }`}
              />
            </div>

            <div className="relative flex items-center gap-1">
              <div className="relative flex-1">
                <Calendar className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  autoComplete="off"
                  placeholder="Zweck / Event (z.B. Sommerfest)"
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-page border border-control text-xs sm:text-sm text-fg placeholder:text-muted focus:border-fg focus:outline-none"
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleConfirmCartBooking}
            className={`flex items-center justify-center gap-2 px-6 py-3 rounded-lg font-bold text-sm transition cursor-pointer ${modeConfig.buttonClass}`}
          >
            <Check className="w-5 h-5 stroke-[2.5]" />
            <span>
              {modeConfig.actionText} ({cartEntries.length})
            </span>
          </button>
        </div>
        {nameError && (
          <p className="text-xs text-no font-medium">
            {nameErrorMessage ||
              'Bitte gib deinen Namen ein – bei der Entnahme aus dem Keller ist die Namensangabe verpflichtend.'}
          </p>
        )}
      </div>
    </div>
  );
};
