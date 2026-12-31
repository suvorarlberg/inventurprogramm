# Inventurprogramm (Vereinskeller)

Inventur- und Bestandsprogramm für den Keller der Schülerunion Vorarlberg. Läuft als Web-App
(PWA) auf Handy und PC und funktioniert auch im Keller ohne Empfang. Buchungen werden später mit
dem PocketBase-Server abgeglichen.

- App: https://keller.schuelerunion-vorarlberg.at
- Server: https://api.keller.schuelerunion-vorarlberg.at (PocketBase, Version in `server/POCKETBASE_VERSION`, Dashboard nur über SSH-Tunnel)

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

## Datenschutzerklärung

Der Text steht nur in `2_code/public/datenschutz.html` und ist ohne Anmeldung unter
https://keller.schuelerunion-vorarlberg.at/datenschutz.html erreichbar. Diese Adresse gehört auch in App
Store Connect. In der App öffnet sie der Knopf „Datenschutz“ unten auf jeder Seite. Speichert oder
überträgt das Programm künftig andere Daten, muss der Text mit neuem Datum angepasst werden.

Die Löschfristen darin hält das Programm nicht von selbst ein: Konten 30 Tage nach dem Ausscheiden
löschen, einmal im Jahr das Logbuch abschließen, Archivdateien und Kellerlisten nach 1 Jahr löschen,
Sicherungen außerhalb des Servers nach 3 Monaten, gesendete E-Mails im Postfach nach 30 Tagen.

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
die Android-App (`Inventurprogramm.apk`) und stellt beides auf GitHub Pages. Den Ordner `dist` baut
GitHub selbst, er gehört nicht ins Repository.

## Version

Webseite und Android-App haben dieselbe Version. Sie steht nur in `2_code/package.json` und wird vor
jedem Push nach `main` erhöht (`npm version 2.2.1 --no-git-tag-version` im Ordner `2_code`):

- dritte Stelle: kleines Update (Fehler behoben, Texte, Aussehen)
- zweite Stelle: größeres Update (neue Funktion), die dritte geht auf 0
- erste Stelle: ganz großer Umbau, die beiden anderen gehen auf 0

Aus der App heruntergeladen heißt die Android-Datei z. B. `Inventurprogramm-2.2.0.apk`. Die Adresse
`/Inventurprogramm.apk` bleibt gleich, die alte Adresse `/Vereinskeller.apk` funktioniert weiter. Neue
Versionen lassen sich über die alte installieren, solange der Android-Schlüssel und die Paket-ID
`de.vereinskeller.inventur` gleich bleiben. Android braucht dazu außerdem einen steigenden
`versionCode`, den zählt GitHub bei jedem Lauf selbst hoch.

### Updates in der Android-App

Die Android-App zeigt immer die aktuelle Webseite an. Inhalte und Aussehen sind deshalb auch ohne neue
APK aktuell. Die App sucht beim Start, beim
Zurückkehren in die App und alle 30 Minuten nach einer neuen Version (`version.json` auf der Webseite).
Ist die installierte App älter, erscheint oben der Hinweis „Neue Version
verfügbar“. „Aktualisieren“ gleicht offene Buchungen ab, lädt die APK und öffnet die Installation von
Android. Beim ersten Mal fragt Android, ob die App andere Apps installieren darf. Die Daten auf dem
Handy bleiben erhalten. Apps vor 2.3.0 kennen das noch nicht und werden einmal von Hand aktualisiert.

## Server-Änderungen

Änderungen am Server (Ordner `server/`) gehen nicht automatisch online. Sie werden von Hand auf dem
Server eingespielt, siehe `server/README.md`.

## Android-Schlüssel

Die Android-App wird mit einem eigenen Schlüssel signiert. Er liegt **nicht** im Repository, sondern
als zwei Secrets unter GitHub → Settings → Secrets and variables → Actions:

| Secret | Inhalt |
| --- | --- |
| `KELLER_KEYSTORE_BASE64` | Die Schlüsseldatei (`.keystore`), Base64-kodiert |
| `KELLER_KEYSTORE_PASSWORD` | Das Passwort dazu |

Ohne diese Secrets bricht das Veröffentlichen ab. Eine Sicherungskopie von Datei und Passwort gehört an
einen sicheren Ort außerhalb von GitHub: Geht der Schlüssel verloren, lässt sich die installierte App
nicht mehr aktualisieren, sondern nur neu installieren.

Neuen Schlüssel erzeugen (z. B. wenn er bekannt geworden ist):

```
keytool -genkeypair -storetype PKCS12 -keystore vereinskeller.keystore -alias vereinskeller \
  -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Vereinskeller"
base64 -w0 vereinskeller.keystore   # Ausgabe als KELLER_KEYSTORE_BASE64 eintragen
```

Nach einem Schlüsselwechsel muss die Android-App auf jedem Handy einmal deinstalliert und neu
installiert werden. Vorher in der App einmal abgleichen, damit keine Buchung verloren geht.

