# Server-Dateien für das Keller-PocketBase: Wartungsmodus

Gilt für die PocketBase-Instanz des Inventurprogramms (`https://api.keller.schuelerunion-vorarlberg.at`,
Dienst `pocketbase-inventur`, Ordner `/opt/pb_inventur`). **Nicht** auf den SiP-Server kopieren.

## Inhalt

- `pb_migrations/1796250000_keller_maintenance.js` legt `keller_maintenance` an: Wartungsmodus und Text der
  Wartungsseite. Alle dürfen lesen, ändern darf nur der Superuser. **Startet ausgeschaltet.**
- `pb_hooks/keller_maintenance.pb.js`: Konten aus `users` mit der Rolle `admin` schalten den Wartungsmodus im
  Admin-Bereich unter „8. Wartung“, jedes Mal mit dem eigenen Passwort.

Geschrieben für **PocketBase 0.22** (Keller-Server läuft mit 0.22.27, SiP mit 0.40). Nach einem
PocketBase-Update auf 0.23 oder neuer müssen beide Dateien angepasst werden. Vor dem Einspielen prüfen, dass
das Feld `role` in `users` existiert und das eigene Konto dort `admin` hat.

## Einspielen

1. Im PocketBase-Dashboard ein Backup anlegen und herunterladen.
2. Zuerst an einer Kopie testen (siehe „Test an einer Kopie“ unten).
3. Die Migration nach `/opt/pb_inventur/pb_migrations` kopieren, den Hook nach `/opt/pb_inventur/pb_hooks`.
   Den Ordner `pb_hooks` gibt es eventuell noch nicht: `mkdir -p /opt/pb_inventur/pb_hooks`.
4. Nur `pocketbase-inventur` neu starten: `systemctl restart pocketbase-inventur`.
5. Prüfen: `keller_maintenance` hat einen Eintrag `kellerwartung00` mit `active` aus, und
   `https://api.keller.schuelerunion-vorarlberg.at/api/collections/keller_maintenance/records/kellerwartung00`
   lässt sich ohne Anmeldung öffnen.
6. In der App unter Admin, „8. Wartung“ einmal ein- und wieder ausschalten.

## Test an einer Kopie

Auf dem Server, ohne den laufenden Dienst zu berühren:

```
cp -a /opt/pb_inventur /root/pb_test
mkdir -p /root/pb_test/pb_hooks
# beide Dateien nach /root/pb_test/pb_migrations und /root/pb_test/pb_hooks kopieren
/root/pb_test/pocketbase --version
/root/pb_test/pocketbase migrate up
```

`--version` darf keine Zeile „Failed to execute“ zeigen, `migrate up` muss „Applied 1796250000_keller_maintenance.js“
melden. Danach die Kopie löschen: `rm -r /root/pb_test`.

## Verhalten der App

- Die App fragt den Stand beim Start, jede Minute und beim Zurückkehren in die App ab.
- Fehlt die Collection auf dem Server (Fehler 404), gibt es keine Wartung. Die App läuft also auch, bevor
  diese Dateien installiert sind.
- Ohne Empfang gilt der zuletzt bekannte Stand, beim allerersten Start „keine Wartung“. Das weicht bewusst
  von SiP ab, damit das Handy im Keller ohne Empfang benutzbar bleibt.
- Über „Admin-Zugang“ auf der Wartungsseite kann sich ein Konto mit der Rolle `admin` anmelden und die App
  auf diesem Gerät trotzdem benutzen, bis die Wartung endet.

**Notfall:** Wer sich aussperrt, schaltet im PocketBase-Dashboard in `keller_maintenance` das Feld `active` aus.
