import React, { useState, useMemo } from 'react';
import {
  ClipboardList,
  ArrowUpRight,
  ArrowDownLeft,
  PackagePlus,
  CheckCircle2,
  Clock,
  RotateCcw,
  Trash2,
  User,
  Calendar,
  Search,
  AlertTriangle,
} from 'lucide-react';
import { InventoryItem, InventoryTransaction, TransactionType } from '../types';
import { formatEnteredAmount } from '../utils/units';
import { isWithdrawalOpen, lineReturnInfo } from '../logic/inventory';
import { useDelayedSearch } from '../hooks/useDelayedSearch';
import { SearchInput } from './ui/SearchInput';

interface HistoryLogViewProps {
  transactions: InventoryTransaction[];
  items: InventoryItem[];
  onStartReturnFromTx: (txId: string) => void;
  onUndoTransaction: (txId: string) => void;
  /** Admins dürfen alle Buchungen rückgängig machen, Mitglieder nur ihre eigenen */
  isAdmin: boolean;
  currentAccountId: string;
}

export const HistoryLogView: React.FC<HistoryLogViewProps> = ({
  transactions,
  items,
  onStartReturnFromTx,
  onUndoTransaction,
  isAdmin,
  currentAccountId,
}) => {
  // Wie auf dem Server (keller_transactions.pb.js). Noch nicht hochgeladene sind sicher die eigenen.
  const canUndo = (tx: InventoryTransaction) =>
    isAdmin || !tx.synced || (Boolean(tx.createdBy) && tx.createdBy === currentAccountId);
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const [filterType, setFilterType] = useState<TransactionType | 'all' | 'open_loans'>('all');
  const searchField = useDelayedSearch();
  const search = searchField.query;

  const filtered = useMemo(() => {
    return transactions.filter((tx) => {
      if (filterType === 'open_loans') {
        if (!isWithdrawalOpen(tx, items)) return false;
      } else if (filterType !== 'all' && tx.type !== filterType) {
        return false;
      }

      if (search.trim()) {
        const q = search.toLowerCase();
        const matchPerson = (tx.personName || '').toLowerCase().includes(q);
        const matchEvent = (tx.eventName || '').toLowerCase().includes(q);
        const matchItems = tx.items.some((i) => i.itemName.toLowerCase().includes(q));
        return matchPerson || matchEvent || matchItems;
      }
      return true;
    });
  }, [transactions, filterType, search, items]);

  const typeBadge = (type: TransactionType) => {
    switch (type) {
      case 'withdraw':
        return {
          label: 'Entnahme',
          icon: ArrowUpRight,
          cls: 'bg-no/15 text-no border-no',
        };
      case 'return':
        return {
          label: 'Rückgabe',
          icon: ArrowDownLeft,
          cls: 'bg-accent-500/15 text-fg border-control',
        };
      case 'restock':
        return {
          label: 'Befüllung / Einkauf',
          icon: PackagePlus,
          cls: 'bg-accent-500/15 text-ok border-ok',
        };
      case 'initial_inventory':
        return {
          label: 'Inventur / Zählung',
          icon: ClipboardList,
          cls: 'bg-warn/15 text-warn border-warn',
        };
    }
  };

  return (
    <div className="space-y-4 pb-16">
      <div className="bg-panel border border-line rounded-lg p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-fg text-base sm:text-lg flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-fg" />
              <span>Buchungs-Logbuch & Offene Event-Entnahmen</span>
            </h2>
            <p className="text-xs text-muted">
              Alle Entnahmen, Rückgaben und Einkäufe im Überblick. Von hier kannst du direkt Reste
              nach einem Event zurückbuchen.
            </p>
          </div>
        </div>

        {/* Filter-Buttons & Suche */}
        <div className="flex flex-col gap-2.5 pt-1">
          <div className="flex min-w-0 gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'all', label: 'Alle Buchungen' },
              { id: 'open_loans', label: 'Offene Entnahmen / Events' },
              { id: 'withdraw', label: 'Entnahmen' },
              { id: 'return', label: 'Rückgaben' },
              { id: 'restock', label: 'Befüllungen' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterType(tab.id as typeof filterType)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  filterType === tab.id
                    ? 'bg-accent-500 text-on-accent'
                    : 'bg-page text-fg border border-line hover:bg-raised'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <SearchInput
              key={searchField.revision}
              initialText={searchField.query}
              onType={searchField.type}
              placeholder="Nach Person, Event oder Artikel filtern..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-page border border-line text-xs sm:text-sm text-fg placeholder:text-muted focus:border-fg focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Liste der Buchungen */}
      {filtered.length === 0 ? (
        <div className="bg-panel border border-line rounded-lg p-8 text-center text-muted text-sm">
          Keine Buchungen für diesen Filter gefunden.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((tx) => {
            const badge = typeBadge(tx.type);
            const BadgeIcon = badge.icon;
            const lineInfos =
              tx.type === 'withdraw'
                ? tx.items.map((line) => lineReturnInfo(tx, line, itemById.get(line.itemId)))
                : [];
            const hasMissing = lineInfos.some((info) => info.state === 'missing');

            return (
              <div
                key={tx.id}
                className="bg-panel border border-line rounded-lg p-4 space-y-3 hover:border-control transition"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full border ${badge.cls}`}
                    >
                      <BadgeIcon className="w-3.5 h-3.5" />
                      {badge.label}
                    </span>

                    {tx.eventName && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-raised text-fg border border-control">
                        <Calendar className="w-3 h-3 text-fg" />
                        {tx.eventName}
                      </span>
                    )}

                    {tx.personName && (
                      <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-raised text-fg">
                        <User className="w-3 h-3 text-muted" />
                        {tx.personName}
                      </span>
                    )}

                    {!tx.synced && !tx.syncError && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-warn/15 text-warn border border-warn">
                        <Clock className="w-3 h-3" />
                        Wartet auf Sync
                      </span>
                    )}
                    {!tx.synced && tx.syncError && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-no/15 text-no border border-no">
                        <AlertTriangle className="w-3 h-3" />
                        Vom Server abgelehnt: {tx.syncError}
                      </span>
                    )}

                    {tx.type === 'withdraw' && tx.status === 'completed' && !hasMissing && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-accent-500/15 text-ok border border-ok">
                        <CheckCircle2 className="w-3 h-3" />
                        Abgeschlossen / Zurückgegeben
                      </span>
                    )}
                    {tx.type === 'withdraw' && hasMissing && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-no/15 text-no border border-no">
                        <AlertTriangle className="w-3 h-3" />
                        Leihgeräte nicht zurückgebucht
                      </span>
                    )}
                    {tx.type === 'withdraw' && tx.status === 'partially_returned' && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-warn/15 text-warn border border-warn">
                        <Clock className="w-3 h-3" />
                        Teilweise zurückgegeben
                      </span>
                    )}
                  </div>

                  <span className="text-xs text-muted">
                    {new Date(tx.timestamp).toLocaleString('de-DE', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                {/* Gebuchte Positionen */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {tx.items.map((line, i) => {
                    const info = lineInfos[i];
                    const showInfo = info && (tx.status !== 'open_loan' || info.returned > 0);
                    return (
                      <div
                        key={`${tx.id}-${i}`}
                        className={`px-3 py-2 rounded-lg bg-page border text-xs ${
                          info?.state === 'missing' ? 'border-no' : 'border-line'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-fg font-medium truncate pr-2">{line.itemName}</span>
                          <span
                            className={`font-bold whitespace-nowrap ${
                              line.quantityChange < 0 ? 'text-no' : 'text-ok'
                            }`}
                          >
                            {line.quantityChange < 0 ? '-' : '+'}
                            {formatEnteredAmount(line.enteredAmount, line.enteredUnit)}
                          </span>
                        </div>
                        {showInfo && (
                          <p
                            className={`mt-1 ${
                              info.state === 'missing'
                                ? 'text-no font-semibold'
                                : info.state === 'open'
                                  ? 'text-warn'
                                  : 'text-muted'
                            }`}
                          >
                            {info.state === 'returned' && 'Vollständig zurück'}
                            {info.state === 'consumed' &&
                              (info.returned > 0
                                ? `${formatEnteredAmount(info.returned, line.enteredUnit)} zurück, Rest verbraucht`
                                : 'Verbraucht')}
                            {info.state === 'open' &&
                              `${formatEnteredAmount(info.returned, line.enteredUnit)} zurück, ${formatEnteredAmount(info.open, line.enteredUnit)} noch offen`}
                            {info.state === 'missing' &&
                              `Nicht zurückgebucht: ${formatEnteredAmount(info.open, line.enteredUnit)}`}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {tx.note && <p className="text-xs text-muted italic">Notiz: {tx.note}</p>}

                {/* Aktionen: Reste zurückgeben oder Buchung stornieren */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
                  {isWithdrawalOpen(tx, items) ? (
                    <button
                      type="button"
                      onClick={() => onStartReturnFromTx(tx.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent-500/15 hover:bg-accent-500/25 border border-control text-fg text-xs font-semibold transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reste / Leihgeräte hierzu zurückgeben</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  {canUndo(tx) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            'Möchtest du diese Buchung wirklich rückgängig machen? Die Bestände werden entsprechend zurückgerechnet.',
                          )
                        ) {
                          onUndoTransaction(tx.id);
                        }
                      }}
                      className="inline-flex items-center gap-1 text-xs text-muted hover:text-no transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Buchung rückgängig machen</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
