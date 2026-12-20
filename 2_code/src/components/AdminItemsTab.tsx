import React from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  Copy,
  QrCode,
  AlertTriangle,
  Calendar,
  Clock,
  Box,
} from 'lucide-react';
import {
  formatExpiryDate,
  formatStockDisplay,
  getDaysUntilExpiry,
  getExpiryStatus,
} from '../utils/units';
import type { AdminState } from './AdminView.state';
import { ItemEditorModal } from './ItemEditor';
import { Button } from './ui/Button';

/** Admin-Bereich „items“, aus AdminView.tsx herausgelöst. */
export const AdminItemsTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const {
    activeCategories,
    adminItemFilter,
    adminItemSearch,
    items,
    onDeleteItem,
    setAdminItemFilter,
    setAdminItemSearch,
    setAdminQuickSpotItem,
    setAdminSubItemsParent,
    setCloningItem,
    startEditItem,
    openNewItemForm,
    itemFormOpen,
    closeItemForm,
    editingItem,
    onSaveItems,
    showBanner,
  } = s;

  return (
    <div className="space-y-5 no-print">
      {/* Großer Knopf zum Anlegen, darunter die Liste */}
      <div className="hidden sm:flex items-center justify-between gap-3 bg-panel border border-line rounded-lg p-4 sm:p-5">
        <div>
          <h3 className="font-bold text-fg text-base">Neuen Artikel einpflegen</h3>
          <p className="text-xs text-muted mt-0.5">
            Name, Art, Einheit und Bestand reichen. Den Rest kannst du später ergänzen.
          </p>
        </div>
        <Button variant="primary" onClick={openNewItemForm}>
          <Plus className="w-4 h-4" aria-hidden="true" />
          Neuer Artikel
        </Button>
      </div>

      <div className="bg-panel border border-line rounded-lg p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-fg text-base">Artikel im Keller ({items.length})</h3>
            <p className="text-xs text-muted mt-0.5">Zum Ändern auf den Stift tippen.</p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap sm:justify-end">
            {items.some((i) => getExpiryStatus(i.expiryDate) === 'expired') && (
              <button
                type="button"
                onClick={() =>
                  setAdminItemFilter((prev) => (prev === 'expired' ? 'all' : 'expired'))
                }
                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full cursor-pointer transition ${
                  adminItemFilter === 'expired'
                    ? 'bg-no text-on-accent'
                    : 'bg-no/20 text-no border border-no hover:bg-no/30'
                }`}
              >
                <AlertTriangle className="w-3 h-3" />
                <span>
                  {items.filter((i) => getExpiryStatus(i.expiryDate) === 'expired').length}{' '}
                  abgelaufen
                </span>
              </button>
            )}
            {items.some((i) => getExpiryStatus(i.expiryDate) === 'warning') && (
              <button
                type="button"
                onClick={() =>
                  setAdminItemFilter((prev) => (prev === 'warning' ? 'all' : 'warning'))
                }
                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full cursor-pointer transition ${
                  adminItemFilter === 'warning'
                    ? 'bg-warn text-on-accent'
                    : 'bg-warn/20 text-warn border border-warn hover:bg-warn/30'
                }`}
              >
                <Clock className="w-3 h-3" />
                <span>
                  {items.filter((i) => getExpiryStatus(i.expiryDate) === 'warning').length} bald
                  fällig
                </span>
              </button>
            )}
          </div>
        </div>

        <Button variant="primary" fullWidth className="sm:hidden" onClick={openNewItemForm}>
          <Plus className="w-4 h-4" aria-hidden="true" />
          Neuer Artikel
        </Button>

        {/* Schnelle Artikelsuche */}
        <div className="relative">
          <input
            type="text"
            value={adminItemSearch}
            onChange={(e) => setAdminItemSearch(e.target.value)}
            placeholder="Suchen nach Name, Stellplatz, Suchbegriff oder Ablaufdatum"
            className="w-full pl-3 pr-8 py-2 rounded-lg bg-page border border-control text-sm text-fg placeholder-muted focus:outline-none focus:border-fg"
          />
          {adminItemSearch && (
            <button
              type="button"
              onClick={() => setAdminItemSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted hover:text-fg"
            >
              ✕
            </button>
          )}
        </div>

        <div className="space-y-2">
          {items
            .filter((item) => {
              if (adminItemFilter === 'expired' && getExpiryStatus(item.expiryDate) !== 'expired') {
                return false;
              }
              if (adminItemFilter === 'warning' && getExpiryStatus(item.expiryDate) !== 'warning') {
                return false;
              }
              if (adminItemSearch.trim()) {
                const q = adminItemSearch.toLowerCase();
                const matchName = item.name.toLowerCase().includes(q);
                const matchLoc = (item.location || '').toLowerCase().includes(q);
                const matchAlias = item.aliases.some((a) => a.toLowerCase().includes(q));
                const matchExp = item.expiryDate
                  ? item.expiryDate.includes(q) || formatExpiryDate(item.expiryDate).includes(q)
                  : false;
                return matchName || matchLoc || matchAlias || matchExp;
              }
              return true;
            })
            .map((item) => {
              const catObj = activeCategories.find((c) => c.id === item.category);
              const subItemsCount = items.filter((s) => s.parentItemId === item.id).length;
              const parentObj = item.parentItemId
                ? items.find((p) => p.id === item.parentItemId)
                : undefined;
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-lg bg-page border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-fg truncate">
                        {parentObj ? `↳ ${item.name}` : item.name}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-raised text-fg border border-control">
                        {catObj?.shortLabel || catObj?.label || item.categoryLabel || item.category}
                      </span>
                      {subItemsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setAdminSubItemsParent(item)}
                          className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-warn/20 hover:bg-warn/30 text-warn border border-warn cursor-pointer"
                          title="Unterartikel in dieser Kiste anzeigen / bearbeiten"
                        >
                          <Box className="w-3 h-3 text-warn" />
                          <span>Kiste ({subItemsCount} Unterartikel)</span>
                        </button>
                      )}
                      {parentObj && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-warn/10 text-warn border border-warn">
                          <Box className="w-3 h-3 text-warn" />
                          <span>In: {parentObj.name}</span>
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
                                <AlertTriangle className="w-3 h-3 text-no shrink-0" />
                                MHD abgelaufen ({formatted})
                              </span>
                            );
                          }
                          if (status === 'warning') {
                            return (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-warn/20 text-warn border border-warn">
                                <Clock className="w-3 h-3 text-warn shrink-0" />
                                MHD {days === 0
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
                    <div className="text-xs text-muted mt-0.5">
                      Bestand:{' '}
                      <strong className="text-ok">{formatStockDisplay(item).primaryText}</strong> •
                      Min: {item.minStock} {item.unit}
                      {item.location ? ` • Ort: ${item.location}` : ''}
                      {item.aliases.length > 0
                        ? ` • Begriffe: ${item.aliases.slice(0, 3).join(', ')}`
                        : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setAdminSubItemsParent(item)}
                      className="p-2 rounded-lg bg-raised hover:bg-raised text-warn cursor-pointer"
                      title="Unterartikel / Kisten-Inhalt verwalten (z. B. 15 Artikel in dieser Kiste)"
                    >
                      <Box className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminQuickSpotItem(item)}
                      className="p-2 rounded-lg bg-raised hover:bg-raised text-ok cursor-pointer"
                      title="Stellplatz per QR-Scan oder Regal-Auswahl zuweisen"
                    >
                      <QrCode className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCloningItem(item)}
                      className="p-2 rounded-lg bg-raised hover:bg-raised text-fg hover:text-fg cursor-pointer"
                      title="Artikel klonen (Bestätigungsfenster öffnen, inkl. Unterartikel)"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditItem(item)}
                      className="p-2 rounded-lg bg-raised hover:bg-raised text-fg cursor-pointer"
                      title="Bearbeiten"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Artikel „${item.name}“ wirklich löschen?`)) {
                          onDeleteItem(item.id);
                        }
                      }}
                      className="p-2 rounded-lg bg-raised hover:bg-no/20 text-muted hover:text-no cursor-pointer"
                      title="Löschen"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
      <ItemEditorModal
        isOpen={itemFormOpen}
        onClose={closeItemForm}
        items={items}
        categories={activeCategories}
        editingItem={editingItem}
        isAdmin
        onSave={({ upserts, deleteIds }) => {
          onSaveItems(upserts, deleteIds);
          showBanner(
            editingItem
              ? `„${upserts[0]?.drinkGroupName || upserts[0]?.name}“ wurde gespeichert.`
              : `„${upserts[0]?.drinkGroupName || upserts[0]?.name}“ wurde angelegt.`,
          );
        }}
        onClone={(item) => {
          closeItemForm();
          setCloningItem(item);
        }}
        onOpenContainer={(item) => {
          closeItemForm();
          setAdminSubItemsParent(item);
        }}
      />
    </div>
  );
};
