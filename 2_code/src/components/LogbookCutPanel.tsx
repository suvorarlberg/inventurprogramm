import React, { useState } from 'react';
import { Archive, Download } from 'lucide-react';
import { AppSettings, InventoryItem, InventoryTransaction } from '../types';
import { planLogbookCut } from '../logic/inventory';
import { deleteTransactionsFromPocketBase } from '../utils/pocketbaseSync';
import { exportTransactionsToCsv } from '../utils/csvHelper';
import { saveTextFile } from '../utils/saveFile';
import { askConfirm, showMessage } from './ui/dialogs';

interface Props {
  items: InventoryItem[];
  transactions: InventoryTransaction[];
  settings: AppSettings;
  onKeepOnlyTransactions: (keepIds: string[]) => void;
}

/**
 * Logbuch abschließen: Alles Erledigte wird gesichert (Datei) und vom Server entfernt. Offene
 * Entnahmen bleiben. Bestände ändern sich nicht.
 */
export const LogbookCutPanel: React.FC<Props> = ({
  items,
  transactions,
  settings,
  onKeepOnlyTransactions,
}) => {
  const [progress, setProgress] = useState<string | null>(null);
  const [backedUp, setBackedUp] = useState(false);
  const { keep, remove } = planLogbookCut(transactions, items);
  const openCount = keep.filter((t) => t.type === 'withdraw').length;

  /** Schritt 1: alle Buchungen als Datei sichern (Excel-Tabelle und vollständig als JSON) */
  async function backup() {
    const date = new Date().toISOString().slice(0, 10);
    const csvSaved = await saveTextFile(
      exportTransactionsToCsv(transactions),
      `Vereinskeller_Logbuch_bis_${date}.csv`,
    );
    if (!csvSaved) return;
    const jsonSaved = await saveTextFile(
      JSON.stringify(transactions, null, 2),
      `Vereinskeller_Logbuch_bis_${date}.json`,
      'application/json',
    );
    if (jsonSaved) setBackedUp(true);
  }

  /** Schritt 2: Erledigtes vom Server entfernen */
  async function run() {
    if (!navigator.onLine) {
      showMessage('Ohne Internet geht das nicht. Bitte später noch einmal versuchen.', 'no');
      return;
    }
    if (transactions.some((t) => !t.synced)) {
      showMessage(
        'Es gibt noch Buchungen, die nicht auf dem Server sind. Bitte zuerst abgleichen (Pfeile oben rechts).',
        'no',
      );
      return;
    }
    const ok = await askConfirm({
      title: 'Logbuch abschließen?',
      message: `${remove.length} erledigte Buchungen werden vom Server entfernt. ${openCount} offene Entnahmen bleiben. Hast du die beiden Sicherungsdateien (CSV und JSON) gespeichert? Die Bestände ändern sich nicht. Das lässt sich nicht rückgängig machen.`,
      confirmLabel: 'Ja, abschließen',
      danger: true,
    });
    if (!ok) return;

    const ids = remove.map((t) => t.id);
    setProgress(`0 von ${ids.length} entfernt …`);
    const failed = await deleteTransactionsFromPocketBase(settings, ids, (done) =>
      setProgress(`${done} von ${ids.length} entfernt …`),
    );
    setProgress(null);
    const failedSet = new Set(failed);
    onKeepOnlyTransactions([...keep.map((t) => t.id), ...failed]);
    if (failed.length === 0) {
      showMessage(
        `Das Logbuch ist abgeschlossen. ${ids.length} Buchungen wurden gesichert und entfernt, ${openCount} offene Entnahmen sind geblieben.`,
        'ok',
      );
    } else {
      showMessage(
        `${ids.length - failedSet.size} Buchungen wurden entfernt, ${failedSet.size} nicht. Prüfe die Verbindung und versuche es noch einmal.`,
        'no',
      );
    }
  }

  return (
    <div className="bg-panel border border-line rounded-lg p-5 space-y-4 md:col-span-2">
      <h3 className="font-bold text-fg text-base flex items-center gap-2">
        <Archive className="w-5 h-5 text-fg" />
        <span>Logbuch abschließen</span>
      </h3>
      <p className="text-xs text-muted leading-relaxed">
        Damit das Logbuch nicht immer größer wird, kannst du es z. B. einmal im Jahr abschließen.
        Alle Buchungen werden zuerst als Datei gesichert (Excel-CSV und JSON). Dann werden die
        erledigten Buchungen vom Server entfernt. Offene Entnahmen, also alles, was noch nicht
        zurück ist, bleiben samt ihren Rückgaben. Die Bestände ändern sich nicht. Bitte alle vorher
        die App neu laden lassen.
      </p>
      <p className="text-sm text-fg">
        Jetzt: {transactions.length} Buchungen. Nach dem Abschließen: {keep.length} (davon{' '}
        {openCount} offene Entnahmen).
      </p>
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => void backup()}
          disabled={progress !== null || remove.length === 0}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent-500 hover:bg-accent-400 text-on-accent text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Download className="w-4 h-4" />
          <span>1. Sicherung herunterladen</span>
        </button>
        <button
          type="button"
          onClick={run}
          disabled={!backedUp || progress !== null || remove.length === 0}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-raised text-fg text-xs sm:text-sm font-semibold border border-no cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Archive className="w-4 h-4" />
          <span>{progress ?? '2. Logbuch abschließen'}</span>
        </button>
      </div>
    </div>
  );
};
