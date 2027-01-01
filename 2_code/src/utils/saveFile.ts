import { Capacitor, registerPlugin } from '@capacitor/core';
import { showMessage } from '../components/ui/dialogs';

/** Speichern-Dialog der Android-App, siehe FileSavePlugin.java */
interface FileSavePlugin {
  saveText(options: {
    filename: string;
    content: string;
    mimeType: string;
  }): Promise<{ saved: boolean }>;
}

const FileSave = registerPlugin<FileSavePlugin>('FileSave');

/** So lange bleibt die Datei für den Browser abrufbar. Manche holen sie erst nach dem Klick ab. */
const REVOKE_DELAY_MS = 60_000;

/**
 * Speichert eine Textdatei: im Browser als Download, in der Android-App über den Speichern-Dialog.
 * Liefert false (mit Meldung), wenn nichts gespeichert wurde. Ob ein Download im Browser wirklich
 * ankommt, verrät der Browser nicht, dort heißt true nur „gestartet“.
 */
export async function saveTextFile(
  content: string,
  filename: string,
  mimeType = 'text/csv',
): Promise<boolean> {
  try {
    if (!Capacitor.isNativePlatform()) {
      startBrowserDownload(content, filename, mimeType);
      return true;
    }
    // Die Webseite in der App ist immer aktuell, die installierte App vielleicht noch nicht
    if (!Capacitor.isPluginAvailable('FileSave')) {
      showMessage(
        'Diese App-Version kann noch keine Dateien speichern. Bitte aktualisiere die App oder nutze die Webseite im Browser.',
        'no',
      );
      return false;
    }
    const { saved } = await FileSave.saveText({ filename, content, mimeType });
    showMessage(
      saved ? 'Die Datei ist gespeichert.' : 'Abgebrochen. Die Datei wurde nicht gespeichert.',
      saved ? 'ok' : 'info',
    );
    return saved;
  } catch {
    showMessage(
      `„${filename}“ konnte nicht gespeichert werden. Bitte versuche es noch einmal.`,
      'no',
    );
    return false;
  }
}

function startBrowserDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}
