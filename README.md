# Inventurprogramm (Vereinskeller)

Inventur- und Bestandsprogramm für den Keller der Schülerunion Vorarlberg. Läuft als Web-App
(PWA) auf Handy und PC und funktioniert auch im Keller ohne Empfang. Buchungen werden später mit
dem PocketBase-Server abgeglichen.

- App: https://keller.schuelerunion-vorarlberg.at
- Server: https://api.keller.schuelerunion-vorarlberg.at (PocketBase 0.22, Dashboard unter `/_/`)

## Ordner

| Ordner | Inhalt |
| --- | --- |
| `2_code/` | Die App: React 19, TypeScript, Vite, Tailwind. Android-Hülle über Capacitor in `2_code/android`. |
| `server/` | Migrationen und Hooks für den PocketBase-Server. Anleitung in `server/README.md`. |
| `1_resources/` | Vorlage für den CSV-Import der Erstinventur. |

## Konten und Rechte

- Anmelden geht nur mit einem Konto in der PocketBase-Collection `users`. Benutzername ist
  `vorname.nachname`, intern `vorname.nachname@schuelerunion.at`.
- Rollen: `admin` und `mitglied`. Admins legen Mitglieder in der App an (Admin → Mitglieder → Konten).
  Admin-Konten legt nur der Superuser im Dashboard an.
- Was Mitglieder dürfen, stellt ein Admin unter Admin → Mitglieder → Rechte ein.
- Ohne Anmeldung gibt der Server keine Daten heraus.

## Lokal entwickeln

Im Ordner `2_code`:

```
npm install        # einmalig
npm run dev        # App unter http://localhost:5173
npm test           # Tests der Rechenlogik
npm run e2e        # Oberflächen-Tests im Browser gegen ein Test-PocketBase (einmalig: npx playwright install chromium)
npm run build      # Typprüfung und Produktions-Build nach dist/
npm run format     # Code einheitlich formatieren
npm run lint       # Code automatisch auf typische Fehler prüfen (ESLint)
```

## Veröffentlichen

Jeder Push nach `main` baut über GitHub Actions (`.github/workflows/deploy.yml`) die Web-App und
die Android-App (`Vereinskeller.apk`) und stellt beides auf GitHub Pages. Den Ordner `dist` baut
GitHub selbst, er gehört nicht ins Repository.

Änderungen am Server (Ordner `server/`) gehen nicht automatisch online. Sie werden von Hand auf dem
Server eingespielt, siehe `server/README.md`.
