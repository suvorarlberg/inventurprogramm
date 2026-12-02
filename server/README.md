# Server-Dateien für das Keller-PocketBase: Wartungsmodus

Gilt für die PocketBase-Instanz des Inventurprogramms (`https://api.keller.schuelerunion-vorarlberg.at`,
Dienst `pocketbase-inventur`, Ordner `/opt/pb_inventur`). **Nicht** auf den SiP-Server kopieren.

## Inhalt

- `pb_migrations/1796250000_keller_maintenance.js` legt `keller_maintenance` an: Wartungsmodus und Text der
  Wartungsseite. Alle dürfen lesen, ändern darf nur der Superuser. **Startet ausgeschaltet.**
- `pb_hooks/keller_maintenance.pb.js`: Konten aus `users` mit der Rolle `admin` schalten den Wartungsmodus im
  Admin-Bereich unter „8. Wartung“, jedes Mal mit dem eigenen Passwort.

Geschrieben für dieselbe PocketBase-Version wie SiP (v0.40.x). Vor dem Einspielen prüfen, dass das Feld
`role` in `users` existiert und das eigene Konto dort `admin` hat.

## Einspielen

1. Im PocketBase-Dashboard ein Backup anlegen und herunterladen.
2. Die Migration nach `/opt/pb_inventur/pb_migrations` kopieren, den Hook nach `/opt/pb_inventur/pb_hooks`.
3. Nur `pocketbase-inventur` neu starten.
4. Prüfen: `keller_maintenance` hat einen Eintrag `kellerwartung00` mit `active` aus, und
   `https://api.keller.schuelerunion-vorarlberg.at/api/collections/keller_maintenance/records/kellerwartung00`
   lässt sich ohne Anmeldung öffnen.
5. In der App unter Admin, „8. Wartung“ einmal ein- und wieder ausschalten.

## Verhalten der App

- Die App fragt den Stand beim Start, jede Minute und beim Zurückkehren in die App ab.
- Fehlt die Collection auf dem Server (Fehler 404), gibt es keine Wartung. Die App läuft also auch, bevor
  diese Dateien installiert sind.
- Ohne Empfang gilt der zuletzt bekannte Stand, beim allerersten Start „keine Wartung“. Das weicht bewusst
  von SiP ab, damit das Handy im Keller ohne Empfang benutzbar bleibt.
- Über „Admin-Zugang“ auf der Wartungsseite kann sich ein Konto mit der Rolle `admin` anmelden und die App
  auf diesem Gerät trotzdem benutzen, bis die Wartung endet.

**Notfall:** Wer sich aussperrt, schaltet im PocketBase-Dashboard in `keller_maintenance` das Feld `active` aus.
