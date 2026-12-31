import React from 'react';
import { Download, Upload } from 'lucide-react';
import {
  exportInventoryToCsv,
  exportTransactionsToCsv,
  generateCsvTemplate,
} from '../utils/csvHelper';
import { saveTextFile } from '../utils/saveFile';
import type { AdminState } from './AdminView.state';
import { LogbookCutPanel } from './LogbookCutPanel';

/** Admin-Bereich „csv“, aus AdminView.tsx herausgelöst. */
export const AdminCsvTab: React.FC<{ s: AdminState }> = ({ s }) => {
  const {
    activeCategories,
    handleCsvFileUpload,
    items,
    transactions,
    settings,
    isCurrentUserAdmin,
    onKeepOnlyTransactions,
  } = s;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 no-print">
      <div className="bg-panel border border-line rounded-lg p-5 space-y-4">
        <h3 className="font-bold text-fg text-base flex items-center gap-2">
          <Upload className="w-5 h-5 text-fg" />
          <span>Erstinventur per Excel / CSV importieren</span>
        </h3>
        <p className="text-xs text-muted leading-relaxed">
          Ideal für die schnelle Erstinventur am PC: Lade dir die Muster-Vorlage herunter, befülle
          sie in Excel oder LibreOffice und lade sie hier wieder hoch. Auch neue Kategorien in der
          Spalte „Kategorie“ werden beim Import automatisch angelegt!
        </p>

        <div className="flex flex-wrap gap-2.5 pt-2">
          <button
            type="button"
            onClick={() =>
              void saveTextFile(generateCsvTemplate(), 'Vereinskeller_Erstinventur_Vorlage.csv')
            }
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-raised hover:bg-raised text-fg text-xs sm:text-sm font-semibold border border-control cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>1. CSV-Mustervorlage herunterladen</span>
          </button>

          <label className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent text-xs sm:text-sm font-bold cursor-pointer">
            <Upload className="w-4 h-4 stroke-[2.5]" />
            <span>2. Ausgefüllte CSV-Datei importieren</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFileUpload}
              className="hidden"
            />
          </label>
        </div>
      </div>

      <div className="bg-panel border border-line rounded-lg p-5 space-y-4">
        <h3 className="font-bold text-fg text-base flex items-center gap-2">
          <Download className="w-5 h-5 text-ok" />
          <span>Aktuellen Bestand & Logbuch exportieren</span>
        </h3>
        <p className="text-xs text-muted leading-relaxed">
          Exportiere jederzeit den kompletten aktuellen Kellerbestand oder das Buchungs-Logbuch als
          deutschsprachige CSV-Tabelle (direkt in Excel mit korrekten Umlauten und Spalten
          öffenbar).
        </p>

        <div className="flex flex-wrap gap-2.5 pt-2">
          <button
            type="button"
            onClick={() =>
              void saveTextFile(
                exportInventoryToCsv(items, activeCategories),
                `Vereinskeller_Bestand_${new Date().toISOString().slice(0, 10)}.csv`,
              )
            }
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent text-xs sm:text-sm font-bold cursor-pointer"
          >
            <Download className="w-4 h-4 stroke-[2.5]" />
            <span>Bestandsliste als Excel-CSV speichern</span>
          </button>

          <button
            type="button"
            onClick={() =>
              void saveTextFile(
                exportTransactionsToCsv(transactions),
                `Vereinskeller_Logbuch_${new Date().toISOString().slice(0, 10)}.csv`,
              )
            }
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-raised hover:bg-raised text-fg text-xs sm:text-sm font-semibold border border-control cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Logbuch / Historie exportieren</span>
          </button>
        </div>
      </div>

      {isCurrentUserAdmin && onKeepOnlyTransactions && (
        <LogbookCutPanel
          items={items}
          transactions={transactions}
          settings={settings}
          onKeepOnlyTransactions={onKeepOnlyTransactions}
        />
      )}
    </div>
  );
};
