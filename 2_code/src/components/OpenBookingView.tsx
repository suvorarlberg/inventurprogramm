import React from 'react';
import {
  ArrowUpRight,
  ArrowDownLeft,
  PackagePlus,
  ListChecks,
  FileText,
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
} from 'lucide-react';
import { QrScannerModal } from './QrScannerModal';
import { LocationAssignmentModal } from './LocationAssignmentModal';
import { SubItemsModal } from './SubItemsModal';
import { OpenBookingViewProps, useOpenBookingState } from './OpenBookingView.state';
import { BookingReturnSection } from './BookingReturnSection';
import { BookingTextInput } from './BookingTextInput';
import { BookingItemList } from './BookingItemList';
import { BookingCheckout, BookingNextBar } from './BookingCheckout';
import { ItemEditorModal } from './ItemEditor';
import { useMediaQuery } from '../hooks/useMediaQuery';

export type { OpenBookingViewProps } from './OpenBookingView.state';

export const OpenBookingView: React.FC<OpenBookingViewProps> = (props) => {
  const s = useOpenBookingState(props);
  const isWide = useMediaQuery('(min-width: 1024px)');
  const {
    activeLocationSpot,
    canBook,
    canRestock,
    cartEntries,
    globalScannerOpen,
    inputMethod,
    items,
    locationEditingItem,
    mhdDateDraft,
    mhdEditingItem,
    mode,
    modeConfig,
    onSaveItems,
    isAdmin,
    canCreateItems,
    checkoutOpen,
    setCheckoutOpen,
    searchFocused,
    newItemOpen,
    setNewItemOpen,
    searchQuery,
    selectedCategory,
    settings,
    onAssignItemToParent,
    onBulkUpdateItemLocations,
    onDeleteItem,
    onUpdateItemExpiry,
    onUpdateItemLocation,
    recentWithdrawals,
    setActiveLocationSpot,
    setActiveReturnTxId,
    setExpandedBoxIds,
    setGlobalScannerOpen,
    setInputMethod,
    setLocationEditingItem,
    setMhdDateDraft,
    setMhdEditingItem,
    setMode,
    setSearchQuery,
    setSelectedCategory,
    setSubItemsManagingParent,
    setSuccessBanner,
    subItemsManagingParent,
    successBanner,
    warningBanner,
  } = s;

  const showCart = canBook || canRestock;
  // Am Handy: zweiter Schritt als eigener Bildschirm
  if (!isWide && checkoutOpen && cartEntries.length > 0) {
    return (
      <div className="pb-10">
        <BookingCheckout s={s} onBack={() => setCheckoutOpen(false)} />
      </div>
    );
  }

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
      <div className={`space-y-5 min-w-0 ${showCart && !isWide ? 'pb-28' : 'pb-10'}`}>
        {/* Erfolgs-Banner */}
        {successBanner && (
          <div className="flex items-center gap-3 p-4 rounded-lg bg-accent-500/20 border border-ok text-ok animate-fade-in">
            <CheckCircle2 className="w-5 h-5 text-ok shrink-0" />
            <span className="text-sm font-medium">{successBanner}</span>
          </div>
        )}

        {/* Warn-Banner (z. B. fehlender Pflichtname oder Rückgabe-Limit erreicht) */}
        {warningBanner && (
          <div className="flex items-center gap-3 p-4 rounded-lg bg-warn/20 border border-warn text-warn animate-fade-in">
            <AlertCircle className="w-5 h-5 text-warn shrink-0" />
            <span className="text-sm font-medium">{warningBanner}</span>
          </div>
        )}

        {!canBook && !canRestock && (
          <div className="p-3.5 rounded-lg bg-warn/15 border border-warn text-xs text-warn flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-warn shrink-0" />
            <span>
              <strong>Nur-Lese-Ansicht:</strong> Dein Account ist für das Einsehen des
              Kellerbestands freigeschaltet. Ein-/Ausbuchungen und Nachbestellungen sind für deinen
              Account deaktiviert.
            </span>
          </div>
        )}

        {/* 1. Haupt-Modus-Umschalter: Entnehmen | Zurückgeben | Befüllen */}
        {(canBook || canRestock) && (
          <div>
            <div className="grid grid-flow-col auto-cols-fr gap-1.5">
              {canBook && (
                <button
                  onClick={() => {
                    setMode('withdraw');
                    setActiveReturnTxId(null);
                  }}
                  className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[15px] leading-tight transition-colors cursor-pointer ${
                    mode === 'withdraw'
                      ? 'border-accent-500 bg-accent-500 font-semibold text-on-accent hover:bg-accent-400'
                      : 'border-control font-medium text-fg hover:bg-raised'
                  }`}
                >
                  <ArrowUpRight className="hidden h-4 w-4 sm:block" aria-hidden="true" />
                  <span>Entnehmen</span>
                </button>
              )}

              {canBook && (
                <button
                  onClick={() => setMode('return')}
                  className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[15px] leading-tight transition-colors cursor-pointer ${
                    mode === 'return'
                      ? 'border-accent-500 bg-accent-500 font-semibold text-on-accent hover:bg-accent-400'
                      : 'border-control font-medium text-fg hover:bg-raised'
                  }`}
                >
                  <ArrowDownLeft className="hidden h-4 w-4 sm:block" aria-hidden="true" />
                  <span>Zurückgeben</span>
                  {recentWithdrawals.length > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        mode === 'return' ? 'bg-page text-fg' : 'bg-accent-500/20 text-fg'
                      }`}
                    >
                      {recentWithdrawals.length}
                    </span>
                  )}
                </button>
              )}

              {canRestock && (
                <button
                  onClick={() => {
                    setMode('restock');
                    setActiveReturnTxId(null);
                  }}
                  className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[15px] leading-tight transition-colors cursor-pointer ${
                    mode === 'restock'
                      ? 'border-accent-500 bg-accent-500 font-semibold text-on-accent hover:bg-accent-400'
                      : 'border-control font-medium text-fg hover:bg-raised'
                  }`}
                >
                  <PackagePlus className="hidden h-4 w-4 sm:block" aria-hidden="true" />
                  <span>Befüllen</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Spezial-Bereich bei "Zurückgeben": Frühere Entnahme / Event auswählen */}
        {mode === 'return' && <BookingReturnSection s={s} />}

        {/* 2. Umschalter zwischen "Kategorisierte Klick-Liste" und "Textblock einfügen" */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-panel border border-line rounded-lg p-3.5">
          <div>
            <span
              className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full border mb-1 ${modeConfig.badgeClass}`}
            >
              {modeConfig.title}
            </span>
            <p className="text-xs text-muted">{modeConfig.subtitle}</p>
          </div>

          <div className="flex bg-page p-1 rounded-lg border border-line self-start sm:self-auto w-full sm:w-auto">
            <button
              onClick={() => setInputMethod('list')}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                inputMethod === 'list' ? 'bg-raised text-fg' : 'text-muted hover:text-fg'
              }`}
            >
              <ListChecks className="w-4 h-4 text-fg" />
              <span>Klick-Liste (+/-)</span>
            </button>
            <button
              onClick={() => setInputMethod('text')}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                inputMethod === 'text' ? 'bg-raised text-fg' : 'text-muted hover:text-fg'
              }`}
            >
              <FileText className="w-4 h-4 text-warn" />
              <span>Textblock einfügen</span>
            </button>
          </div>
        </div>

        {/* EINGABEMETHODE B: Intelligenter Textblock-Parser */}
        {inputMethod === 'text' && <BookingTextInput s={s} />}

        {/* EINGABEMETHODE A: Kategorisierte Klick-Liste */}
        {inputMethod === 'list' && <BookingItemList s={s} />}

        {/* 3. Am Handy schmale Leiste „Weiter“ (beim Suchen ausgeblendet, damit die Tastatur Platz hat) */}
        {!isWide && cartEntries.length > 0 && !searchFocused && (
          <BookingNextBar s={s} onNext={() => setCheckoutOpen(true)} />
        )}
        {/* MHD Bearbeitungs-Modal */}
        {mhdEditingItem && (
          <div className="fixed inset-0 z-50 bg-page backdrop-blur-sm flex items-center justify-center p-4 no-print">
            <div className="bg-panel border border-control rounded-lg p-5 max-w-sm w-full space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-fg text-base flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-fg" />
                  <span>Ablaufdatum / MHD</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setMhdEditingItem(null)}
                  className="text-muted hover:text-fg p-1 rounded-lg cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div>
                <div className="text-xs text-muted">Artikel:</div>
                <div className="font-semibold text-fg text-sm">{mhdEditingItem.name}</div>
              </div>
              <div>
                <label className="block text-xs text-fg mb-1">
                  Ablaufdatum (Mindesthaltbarkeitsdatum):
                </label>
                <input
                  type="date"
                  value={mhdDateDraft}
                  onChange={(e) => setMhdDateDraft(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-page border border-control text-sm text-fg [color-scheme:dark] focus:outline-none focus:border-fg"
                />
              </div>
              <div className="flex items-center gap-2 pt-2">
                {mhdEditingItem.expiryDate && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onUpdateItemExpiry) {
                        onUpdateItemExpiry(mhdEditingItem.id, undefined);
                      }
                      setMhdEditingItem(null);
                    }}
                    className="flex-1 py-2 px-3 rounded-lg bg-no/20 hover:bg-no/30 text-no text-xs font-semibold border border-no cursor-pointer"
                  >
                    MHD entfernen
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (onUpdateItemExpiry) {
                      onUpdateItemExpiry(mhdEditingItem.id, mhdDateDraft.trim() || undefined);
                    }
                    setMhdEditingItem(null);
                  }}
                  className="flex-1 py-2 px-3 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent text-xs font-bold cursor-pointer"
                >
                  Speichern
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Stellplatz einem einzelnen Artikel per QR-Scan oder Auswahl zuweisen */}
        <QrScannerModal
          isOpen={Boolean(locationEditingItem)}
          onClose={() => setLocationEditingItem(null)}
          items={items}
          title={
            locationEditingItem
              ? `Stellplatz für „${locationEditingItem.name}“`
              : 'Stellplatz wählen'
          }
          subtitle="Scanne den QR-Code am Regal oder wähle Regal (GER, TMR, TSR, MR), Ebene (0–3) & Platz (1–20)."
          currentLocationText={locationEditingItem?.location}
          onSelectLocation={(spot) => {
            if (locationEditingItem && onUpdateItemLocation) {
              onUpdateItemLocation(locationEditingItem.id, spot.fullDisplayLabel);
              setSuccessBanner(
                `Stellplatz „${spot.fullDisplayLabel}“ wurde „${locationEditingItem.name}“ zugewiesen.`,
              );
            }
            setLocationEditingItem(null);
          }}
          onClearLocation={() => {
            if (locationEditingItem && onUpdateItemLocation) {
              onUpdateItemLocation(locationEditingItem.id, undefined);
            }
            setLocationEditingItem(null);
          }}
        />

        {/* Globaler Stellplatz-Scanner (öffnet danach das Stellplatz-Fenster zum Filtern oder Zuweisen) */}
        <QrScannerModal
          isOpen={globalScannerOpen}
          onClose={() => setGlobalScannerOpen(false)}
          items={items}
          title="Stellplatz-QR scannen oder auswählen"
          subtitle="Scanne ein Regalschild im Keller, um die dortigen Artikel zu sehen oder nachträglich Artikel mit diesem Platz zu verbinden."
          onSelectLocation={(spot) => {
            setGlobalScannerOpen(false);
            setActiveLocationSpot(spot);
          }}
        />

        {/* Stellplatz-Detail- & Schnell-Zuweisungs-Fenster */}
        <LocationAssignmentModal
          spot={activeLocationSpot}
          items={items}
          onClose={() => setActiveLocationSpot(null)}
          onAssignItemToSpot={(itemId, spot) => {
            if (onUpdateItemLocation) {
              onUpdateItemLocation(itemId, spot ? spot.fullDisplayLabel : undefined);
            }
          }}
          onAssignMultipleItemsToSpot={(itemIds, spot) => {
            if (onBulkUpdateItemLocations) {
              onBulkUpdateItemLocations(itemIds, spot ? spot.fullDisplayLabel : undefined);
              if (spot) {
                setSuccessBanner(
                  `${itemIds.length} Artikel wurden dem Stellplatz „${spot.fullDisplayLabel}“ zugewiesen.`,
                );
              }
            } else if (onUpdateItemLocation) {
              for (const id of itemIds) {
                onUpdateItemLocation(id, spot ? spot.fullDisplayLabel : undefined);
              }
            }
          }}
          onFilterBySpot={(spot) => {
            setSelectedCategory('all');
            setSearchQuery(spot.code);
          }}
          onSwitchSpotRequest={() => {
            setActiveLocationSpot(null);
            setGlobalScannerOpen(true);
          }}
          onManageSubItems={(parentItem) => {
            setActiveLocationSpot(null);
            setSubItemsManagingParent(parentItem);
          }}
        />

        {/* Unterartikel / Kisten-Inhalt verwalten Modal */}
        <SubItemsModal
          parentItem={
            subItemsManagingParent
              ? items.find((i) => i.id === subItemsManagingParent.id) || subItemsManagingParent
              : null
          }
          items={items}
          onClose={() => setSubItemsManagingParent(null)}
          categories={settings.categories}
          canCreate={canCreateItems}
          canEdit={Boolean(isAdmin && onSaveItems)}
          onSaveItems={(upserts, deleteIds) => {
            onSaveItems?.(upserts, deleteIds);
            if (subItemsManagingParent) {
              setExpandedBoxIds((prev) => ({ ...prev, [subItemsManagingParent.id]: true }));
            }
          }}
          onAssignExistingItemToParent={(itemId, parentItem) => {
            if (onAssignItemToParent) {
              onAssignItemToParent(itemId, parentItem);
              if (parentItem) {
                setExpandedBoxIds((prev) => ({ ...prev, [parentItem.id]: true }));
              }
            }
          }}
          onDeleteSubItem={onDeleteItem}
          onChangeParentLocationRequest={(parentItem) => {
            setSubItemsManagingParent(null);
            setLocationEditingItem(parentItem);
          }}
        />

        {/* Neuer eigenständiger Artikel */}
        {canCreateItems && (
          <ItemEditorModal
            isOpen={newItemOpen}
            onClose={() => setNewItemOpen(false)}
            items={items}
            categories={settings.categories}
            initialName={searchQuery.trim()}
            initialCategory={selectedCategory === 'all' ? undefined : selectedCategory}
            isAdmin={isAdmin}
            onSave={({ upserts, deleteIds }) => {
              onSaveItems?.(upserts, deleteIds);
              setSuccessBanner(
                `„${upserts[0]?.drinkGroupName || upserts[0]?.name}“ wurde als neuer Artikel angelegt.`,
              );
            }}
          />
        )}
      </div>
      {showCart && isWide && (
        <aside
          aria-label="Buchung abschließen"
          className="sticky top-[calc(var(--header-height,8.5rem)+1rem)] max-h-[calc(100dvh-var(--header-height,8.5rem)-2rem)] overflow-y-auto rounded-lg border border-line bg-panel px-5 pt-5 no-print"
        >
          <BookingCheckout s={s} />
        </aside>
      )}
    </div>
  );
};
