# Server-Dateien für das Keller-PocketBase

Gilt für die PocketBase-Instanz des Inventurprogramms (`https://api.keller.schuelerunion-vorarlberg.at`,
Dienst `pocketbase-inventur`, Ordner `/opt/pb_inventur`). **Nicht** auf den SiP-Server kopieren.

## Inhalt

- `pb_migrations/1796250000_keller_maintenance.js` legt `keller_maintenance` an: Wartungsmodus und Text der
  Wartungsseite. Alle dürfen lesen, ändern darf nur der Superuser. **Startet ausgeschaltet.**
- `pb_hooks/keller_maintenance.pb.js`: Konten aus `users` mit der Rolle `admin` schalten den Wartungsmodus im
  Admin-Bereich unter „8. Wartung“, jedes Mal mit dem eigenen Passwort.

**Eingespielt am 2.12.2026.** Sicherung der Datenbank davor: `/root/pb_data_sicherung_2026-12-02`.

**Versionen:** `pb_hooks/` ist für die PocketBase-Version in `POCKETBASE_VERSION` (0.40.6) geschrieben. Die
Fassung für das alte PocketBase 0.22.27 liegt in `pocketbase-0.22/pb_hooks/` (die `.pb.js`-Dateien, dazu
`keller_rights.js` und `keller_totp.js` aus `pb_hooks/`) und ist nur noch für den Rückweg da. Das Update
beschreibt `UPDATE_POCKETBASE.md` Schritt für Schritt. Die Migrationen in `pb_migrations/` sind im alten
Format und auf dem Server schon eingespielt, außer `1797900000_keller_stay_signed_in.js`, `1798000000_keller_rate_limits.js` und
`1798100000_keller_mail.js` (neues Format). Neue Migrationen müssen im Format der neuen Version geschrieben
werden. Vor dem Einspielen prüfen, dass das Feld `role` in `users` existiert und das eigene Konto dort
`admin` hat.

## Konten und Rechte (wie SiP)

- `pb_migrations/1796270000_keller_accounts.js`
  - Ergänzt in `users` die Felder `isDisabled` und `mustChangePassword` (und `role`, falls es fehlt).
  - Setzt die API-Regeln: Admins (Rolle `admin`) legen Mitglieder an, ändern, sperren und löschen sie. Admin-Konten
    lassen sich über die API nicht anlegen, ändern oder löschen, nur im Dashboard.
  - `keller_items` und `keller_transactions` sind ab jetzt nur noch für angemeldete, nicht gesperrte Konten
    lesbar und schreibbar. Vorher waren sie für alle offen.
- `pb_hooks/keller_accounts.pb.js`
  - Neue Mitglieder und Mitglieder mit neu gesetztem Passwort bekommen `mustChangePassword`. Sie können sich
    erst anmelden, wenn sie über `POST /api/keller/password` ein eigenes Passwort (mindestens 10 Zeichen) gesetzt
    haben. Die App führt sie dabei durch.
  - Gesperrte Konten können sich nicht anmelden und keine Sitzung verlängern.

- `pb_migrations/1797900000_keller_stay_signed_in.js`
  - Eine Anmeldung gilt 3 Jahre statt 14 Tage und verlängert sich bei jedem Öffnen der App.
  - Vor einem Rückweg auf PocketBase 0.22 diese Datei aus `/opt/pb_inventur/pb_migrations` löschen.
  - Einspielen: Datei nach `/opt/pb_inventur/pb_migrations` legen und `pocketbase-inventur` neu starten.

Rollen: nur `admin` und `mitglied`. Was Mitglieder sehen und tun dürfen, stellt ein Admin in der App unter
Admin → Mitglieder → Rechte ein. Das wird bisher nur in der App durchgesetzt, der Server prüft nur Anmeldung
und Sperre.

**Umstellung:** Alte App-Passwörter (in der App hinterlegt) gelten nicht mehr. Nach dem Einspielen meldet sich
der Admin mit `admin` an, öffnet Admin → Mitglieder → Konten und legt mit „Konten anlegen“ für alle bisherigen
Mitglieder Konten an. Die vorläufigen Passwörter als Datei speichern und verteilen.

**Zurück (Notfall):** `systemctl stop pocketbase-inventur`, Hook aus `/opt/pb_inventur/pb_hooks` entfernen,
`/opt/pb_inventur/pocketbase migrate down 1`, `systemctl start pocketbase-inventur`. Danach eine App-Version
von vor der Umstellung nötig.

## Rechte für Artikel und Einstellungen

- `pb_hooks/keller_rights.pb.js` und `pb_hooks/keller_rights.js` (beide Dateien gehören zusammen)
  - Artikel anlegen und löschen dürfen nur Admins.
  - Mitglieder dürfen an Artikeln nur Bestand, MHD, Stellplatz, Kiste und Füllstand ändern.
  - Die gemeinsamen Einstellungen (Rechte, Kategorien, Namen) ändern nur Admins. Mitglieder dürfen
    dort nur Kellerlisten speichern.
- Die Regeln in `keller_rights.js` testet die App mit (`2_code/src/__tests__/serverRights.test.ts`).
- Erst einspielen, wenn die App-Version vom 4.12.2026 (oder neuer) online ist. Ältere Versionen
  schreiben bei jeder Buchung die Einstellungen mit und würden bei Mitgliedern abgelehnt.
- Zurück: beide Dateien aus `/opt/pb_inventur/pb_hooks` entfernen und `pocketbase-inventur` neu starten.

- Spalten neben dem `payload` (Name und Kategorie eines Artikels, Art und Zeitpunkt einer Buchung) setzt der
  Server bei Mitgliedern auf den alten Wert zurück, statt abzulehnen. So bleibt keine Buchung älterer
  App-Versionen hängen. Artikel mit reserviertem Namen (`__…`) können Mitglieder nicht anlegen.

## Bremse gegen das Durchprobieren von Passwörtern

- `pb_migrations/1798000000_keller_rate_limits.js` (Format von 0.40): höchstens 10 Anmeldungen und 10 Aufrufe
  von `/api/keller/…` je Internetadresse in 5 Minuten, danach Fehler 429. Der Abgleich hat keine Grenze.
- Die Adresse kommt aus `X-Forwarded-For`, das Caddy setzt. PocketBase darf deshalb nur über Caddy von außen
  erreichbar sein (`--http 127.0.0.1:…`).
- Zurück: im Dashboard unter Settings → Application „Rate limiting“ ausschalten. Vor einem Rückweg auf
  PocketBase 0.22 die Datei aus `/opt/pb_inventur/pb_migrations` löschen.

## Einladung und „Passwort vergessen“ per E-Mail

- `pb_hooks/keller_mail.pb.js`, `pb_hooks/keller_mail.js`, die neue Fassung von `pb_hooks/keller_accounts.pb.js`
  (alle drei gehören zusammen) und `pb_migrations/1798100000_keller_mail.js` (Format von 0.40).
- E-Mails gehen nur an Mitglieder, deren Adresse ein Admin in der App bestätigt hat (Feld `realEmail` in
  `users`). Alle anderen Benutzernamen sehen nur aus wie Adressen. Admin-Konten bekommen nie einen Link.
- Der Link aus der Einladung gilt 7 Tage, der aus „Passwort vergessen“ 30 Minuten, beide nur einmal.
- Solange kein Mailserver eingetragen ist, zeigt die App nichts davon an und alles läuft wie bisher.

**Einspielen (Reihenfolge einhalten):**

1. Im Dashboard ein Backup anlegen. Die vier Dateien nach `/opt/pb_inventur/pb_hooks` und
   `/opt/pb_inventur/pb_migrations` kopieren, dann `systemctl restart pocketbase-inventur`.
2. Im Dashboard unter Settings → Mail settings den Absender (Name und Adresse) eintragen, „Use SMTP mail
   server“ einschalten und Server, Port 587, Benutzername und Passwort eintragen. Hetzner sperrt die Ports 25
   und 465. Das Passwort gehört nur dorthin, nicht ins Repository.
3. Dort mit „Send test email“ eine Test-E-Mail an sich selbst senden.
4. In der App unter Admin → Mitglieder → Konten „Adressen bestätigen“ öffnen, jede Adresse prüfen und
   speichern. Dabei geht keine E-Mail hinaus. „Passwort vergessen“ funktioniert ab dann.

**Zurück:** Mailserver im Dashboard ausschalten. Für den vollen Rückweg die beiden `keller_mail`-Dateien
entfernen, die alte `keller_accounts.pb.js` einspielen, die Migration löschen und den Dienst neu starten.
Vor einem Rückweg auf PocketBase 0.22 die Migration immer löschen.

## Logbuch schützen und 2FA für Admins

- `pb_migrations/1796300000_keller_security.js`
  - Ergänzt in `keller_transactions` das Feld `created_by` (wer die Buchung angelegt hat).
  - Legt `keller_totp` an: die 2FA-Geheimnisse. Ohne API-Regeln, also nur für den Server und den Superuser.
- `pb_hooks/keller_transactions.pb.js` (nutzt `keller_rights.js`)
  - Beim Anlegen einer Buchung setzt der Server `created_by` auf das angemeldete Konto.
  - Mitglieder dürfen an Buchungen nur ändern, was beim Zurückgeben anfällt (Status, was zurück ist).
  - Löschen („Buchung rückgängig machen“) dürfen Mitglieder nur ihre eigenen Buchungen, Admins alle. Ältere
    Buchungen ohne `created_by` löschen nur Admins.
- `pb_hooks/keller_twofactor.pb.js` und `pb_hooks/keller_totp.js` (beide Dateien gehören zusammen)
  - Admins richten 2FA in der App unter Admin → Mitglieder → 2FA ein (QR-Code für eine Authenticator-App).
  - Danach braucht die Anmeldung zusätzlich den 6-stelligen Code. Jeder Code gilt nur einmal. Nach 5 falschen
    Codes ist die Anmeldung 15 Minuten gesperrt.
  - **Handy verloren:** im Dashboard in `keller_totp` den Eintrag mit der ID des Kontos (Feld `user`) löschen.
    Dann geht die Anmeldung wieder nur mit Passwort.
  - Wird ein Konto gelöscht, löscht der Server auch sein 2FA-Geheimnis (nur Fassung für 0.40, ab App-Version
    2.8.0). Dafür nur die neue `keller_twofactor.pb.js` nach `/opt/pb_inventur/pb_hooks` kopieren und
    `systemctl restart pocketbase-inventur`. Für vorher gelöschte Admins einmal im Dashboard in `keller_totp`
    nachsehen: Einträge, deren `user` es in `users` nicht mehr gibt, von Hand löschen.
- Die Regeln testet die App mit (`serverRights.test.ts`, `serverTotp.test.ts`, gegen die Testwerte aus RFC 6238).
- Erst einspielen, wenn die App-Version mit „2FA“ im Admin-Bereich online ist.
- Zurück: die drei Hook-Dateien entfernen, `pocketbase migrate down 1`, Dienst neu starten.

## Sicherung (Backup)

Im Ordner `server/backup/`. Einmal auf dem Server einrichten:

```
apt install -y sqlite3
cp server/backup/keller-backup.sh /usr/local/bin/ && chmod 700 /usr/local/bin/keller-backup.sh
cp server/backup/keller-backup.service server/backup/keller-backup.timer /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now keller-backup.timer
systemctl start keller-backup.service    # erste Sicherung sofort, Ausgabe: journalctl -u keller-backup
```

- Jede Nacht um 3:30 Uhr eine Sicherung nach `/var/backups/pb_inventur/keller_<Datum>.tar.gz`
  (Datenbank, Dateien, Hooks, Migrationen). Die letzten 14 bleiben. Eine beschädigte Kopie zählt nicht.
- **Zweite Kopie außerhalb des Servers:** Fällt der Server aus, sind auch die Sicherungen dort weg. Am
  eigenen Rechner zum Beispiel einmal pro Woche:
  `scp root@91.98.11.247:/var/backups/pb_inventur/keller_*.tar.gz ~/Keller-Sicherungen/`
- **Wiederherstellung üben (einmal, dann jedes halbe Jahr):** `bash server/backup/restore-test.sh <Sicherung>`
  startet die Sicherung als zweites PocketBase auf Port 8095, ohne den laufenden Dienst zu berühren, und
  zeigt die Zahl der Artikel, Buchungen und Konten. Über `ssh -L 8095:127.0.0.1:8095 …` im Browser ansehen.
- **Ernstfall:** `systemctl stop pocketbase-inventur`, `pb_data` beiseitelegen, `data.db` (und `storage/`)
  aus der Sicherung nach `/opt/pb_inventur/pb_data/` entpacken, `systemctl start pocketbase-inventur`.

## Automatischer Test

`server/test/run.sh` spielt das Update nach: Es startet PocketBase 0.22.27 mit allen Migrationen und den
alten Hooks, legt Testdaten an, wechselt dann auf die neue Version mit den neuen Hooks und prüft die Regeln
gegen den echten Server: Altdaten noch da, vorläufiges Passwort, Sperre, Rechte an Artikeln, `created_by`
und Löschen von Buchungen, 2FA, Wartungsmodus und das Abholen nur geänderter Buchungen. Mit
`PB_MODE=legacy` prüft es die alte Fassung. Beides läuft bei jedem Pull Request und vor jedem
Veröffentlichen in GitHub Actions, ebenso die Oberflächen-Tests gegen beide Fassungen.

`server/test/pb_migrations_base` legt nur für den Test die Collections an, die auf dem echten Server schon
von Hand angelegt wurden. **Nicht auf den Server kopieren.**

## Admin-Konto auf dem Server (am 2.12.2026 eingerichtet)

Der Admin in der App („admin“ mit dem App-Passwort) ist kein PocketBase-Konto. Für den Wartungsschalter braucht
es ein echtes Konto in `users`. Im Dashboard eingerichtet:

1. `users` → Zahnrad → Fields: neues Feld `role` (Plain text).
2. API Rules: an **Create rule** und **Update rule** jeweils `@request.data.role:isset = false` angehängt (bzw.
   eingetragen, wenn die Regel leer war). So kann niemand über die App oder die API seine eigene Rolle setzen.
3. Neuer Eintrag `admin@schuelerunion.at` mit eigenem Passwort, `role` = `admin`, `verified` an.

Im Wartungsschalter meldet man sich dann mit `admin` und diesem Passwort an.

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

`--version` darf keine Zeile „Failed to execute“ zeigen, `migrate up` muss „Applied …“ für jede neue Migration melden
(zuletzt `1796270000_keller_accounts.js`). Danach die Kopie löschen: `rm -r /root/pb_test`.

## Verhalten der App

- Die App fragt den Stand beim Start, jede Minute und beim Zurückkehren in die App ab.
- Fehlt die Collection auf dem Server (Fehler 404), gibt es keine Wartung. Die App läuft also auch, bevor
  diese Dateien installiert sind.
- Ohne Empfang gilt der zuletzt bekannte Stand, beim allerersten Start „keine Wartung“. Das weicht bewusst
  von SiP ab, damit das Handy im Keller ohne Empfang benutzbar bleibt.
- Über „Admin-Zugang“ auf der Wartungsseite kann sich ein Konto mit der Rolle `admin` anmelden und die App
  auf diesem Gerät trotzdem benutzen, bis die Wartung endet.

**Notfall:** Wer sich aussperrt, schaltet im PocketBase-Dashboard in `keller_maintenance` das Feld `active` aus.

## Dashboard nur über SSH-Tunnel (seit 5.12.2026)

Caddy sperrt für `api.keller.schuelerunion-vorarlberg.at` die Pfade `/_/`, `/api/admins`,
`/api/collections/_superusers` und dessen interne ID `/api/collections/pbc_3142635823` (Antwort 403). Die App
braucht beide nicht. Das Dashboard öffnet man über einen Tunnel:

```
ssh -L 8091:127.0.0.1:8091 root@91.98.11.247
```

Fenster offen lassen, im Browser `http://localhost:8091/_/` öffnen. Überall, wo hier vom Dashboard die Rede ist,
ist dieser Weg gemeint.

- Sicherung der Caddy-Konfiguration vor der Änderung: `/root/Caddyfile.vor-abschotten`.
- Zurück: `cp /root/Caddyfile.vor-abschotten /etc/caddy/Caddyfile && systemctl reload caddy`.
- SSH-Login auf den Server geht nur noch mit Schlüssel (`/etc/ssh/sshd_config.d/01-nur-schluessel.conf`). Das
  root-Passwort gilt nur noch in der Konsole des Server-Anbieters.
