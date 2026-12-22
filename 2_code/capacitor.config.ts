import type { CapacitorConfig } from '@capacitor/cli';
import base from './capacitor.config.json';

/**
 * Android zeigt weiter die Live-Webseite (capacitor.config.json). Die Apple-App bringt alle Dateien
 * selbst mit: Sie startet auch beim ersten Mal ohne Empfang, und Apple lässt keine Apps zu, die nur
 * eine Webseite anzeigen. Erkannt wird sie am Befehl (`npx cap sync ios`).
 */
const isIos = process.argv.includes('ios');

const config: CapacitorConfig = isIos
  ? {
      appId: base.appId,
      appName: base.appName,
      webDir: base.webDir,
      ios: { backgroundColor: '#232426' },
    }
  : base;

export default config;
