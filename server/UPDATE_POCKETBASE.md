# PocketBase-Update von 0.22.27 auf 0.40.6, Schritt für Schritt

Dauer: etwa 30 Minuten. Die App ist nur während Schritt 6 für ein bis zwei Minuten nicht erreichbar. Wer
in dieser Zeit im Keller bucht, verliert nichts: Die App gleicht danach automatisch ab.

Die App funktioniert mit dem alten und dem neuen Server. Es ist also egal, ob du das Update heute oder in
einer Woche machst. Getestet ist genau dieser Weg: altes PocketBase mit Daten, dann Umstieg auf das neue
(`server/test/run.sh`, läuft bei jedem Pull Request).

## Was du brauchst

- Den Mac mit dem Terminal und deinem SSH-Schlüssel für den Server.
- Die neue App-Version ist veröffentlicht (Pull Request „Risiken beheben und Version 2.1.0“ ist gemergt).
  Sonst holt Schritt 6 noch die alten Server-Dateien.
- Ein ruhiger Zeitpunkt, an dem niemand im Keller bucht (z. B. abends).

Alle Befehle gibst du **auf dem Server** ein, also nach Schritt 1. Eine Zeile nach der anderen kopieren,
mit Enter bestätigen und kurz die Ausgabe ansehen.

## 1. Auf den Server

Im Terminal am Mac:

```
ssh root@91.98.11.247
```

## 2. Prüfen, wie der Server läuft

```
systemctl cat pocketbase-inventur | grep ExecStart
/opt/pb_inventur/pocketbase --version
uname -m
```

- Die erste Zeile zeigt, wie PocketBase gestartet wird, z. B.
  `ExecStart=/opt/pb_inventur/pocketbase serve --http 127.0.0.1:8091`. Merk dir den Port (hier `8091`).
- Die zweite Zeile muss `pocketbase version 0.22.27` zeigen.
- Die dritte Zeile zeigt die Bauart des Servers: `x86_64` heißt `amd64`, `aarch64` heißt `arm64`. Das
  brauchst du in Schritt 3.

Steht in `ExecStart` etwas mit `--hooksDir` oder `--dir` mit einem anderen Ordner als `/opt/pb_inventur`,
hier aufhören und Bescheid geben.

## 3. Die neue Version herunterladen (der Server läuft dabei normal weiter)

Für `x86_64`:

```
mkdir -p /root/pb_update && cd /root/pb_update
curl -fsSLO https://github.com/pocketbase/pocketbase/releases/download/v0.40.6/pocketbase_0.40.6_linux_amd64.zip
unzip -o pocketbase_0.40.6_linux_amd64.zip pocketbase
./pocketbase --version
```

Für `aarch64` in der zweiten Zeile `linux_amd64` durch `linux_arm64` ersetzen (auch in der dritten).
Die letzte Zeile muss `pocketbase version 0.40.6` zeigen.

Dann die neuen Server-Dateien holen:

```
mkdir -p /root/pb_update/pb_hooks && cd /root/pb_update/pb_hooks
for f in keller_accounts.pb.js keller_maintenance.pb.js keller_rights.js keller_rights.pb.js keller_totp.js keller_transactions.pb.js keller_twofactor.pb.js; do curl -fsSLO "https://raw.githubusercontent.com/suvorarlberg/inventurprogramm/main/server/pb_hooks/$f"; done
ls
grep -l "PocketBase 0.40" *.pb.js | wc -l
```

`ls` muss die sieben Dateien zeigen, die letzte Zeile muss `5` ausgeben.

## 4. Probelauf an einer Kopie (der Server läuft dabei normal weiter)

Eine Kopie der Daten mit der neuen Version starten. Beim ersten Start stellt PocketBase die Datenbank
auf das neue Format um. Das passiert hier nur an der Kopie.

```
rm -rf /root/pb_probe && cp -a /opt/pb_inventur /root/pb_probe
cd /root/pb_probe
/root/pb_update/pocketbase serve --http 127.0.0.1:8095 --dir /root/pb_probe/pb_data --hooksDir /root/pb_update/pb_hooks --migrationsDir /root/pb_probe/pb_migrations
```

Warten, bis `Server started at http://127.0.0.1:8095` erscheint. Davor dürfen keine Zeilen mit `Error`
oder `Failed` stehen. Das Fenster offen lassen.

Am Mac ein **zweites** Terminal öffnen und einen Tunnel zur Kopie aufbauen:

```
ssh -L 8095:127.0.0.1:8095 root@91.98.11.247
```

Im Browser am Mac `http://localhost:8095/_/` öffnen und mit deinem Dashboard-Zugang (Superuser) anmelden.
Prüfen:

- Unter Collections gibt es `users`, `keller_items`, `keller_transactions`, `keller_maintenance` und
  `keller_totp`, und die Zahl der Einträge stimmt ungefähr.
- In `keller_maintenance` steht der Eintrag `kellerwartung00`.

Passt alles: im zweiten Terminal `exit` eingeben, im ersten Terminal mit **Strg+C** die Kopie beenden und
sie löschen:

```
rm -rf /root/pb_probe
```

Klappt hier etwas nicht, nicht weitermachen. Der echte Server ist bis hierhin unverändert.

## 5. Sicherung anlegen

```
systemctl stop pocketbase-inventur
cp -a /opt/pb_inventur /root/pb_inventur_vor_0.40
```

Ab jetzt ist die App kurz nicht erreichbar. Also gleich weiter mit Schritt 6.

## 6. Das Update

```
cp /root/pb_update/pocketbase /opt/pb_inventur/pocketbase
rm -f /opt/pb_inventur/pb_hooks/*.js
cp /root/pb_update/pb_hooks/*.js /opt/pb_inventur/pb_hooks/
systemctl start pocketbase-inventur
sleep 3
systemctl status pocketbase-inventur --no-pager
```

Dort muss `active (running)` stehen. Dann die letzten Meldungen ansehen:

```
journalctl -u pocketbase-inventur -n 30 --no-pager
```

Es darf kein `Error` oder `Failed` vorkommen. Zuletzt die Adresse von außen prüfen:

```
curl -s https://api.keller.schuelerunion-vorarlberg.at/api/health
```

Die Antwort muss `"message":"API is healthy."` enthalten.

## 7. Superuser-Zugang von außen sperren

Bisher hat Caddy die Superuser-Anmeldung unter `/api/admins` gesperrt. In der neuen Version heißt sie
`/api/collections/_superusers`, und diese Adresse ist noch offen. Die App braucht sie nicht.

```
nano /etc/caddy/Caddyfile
```

Im Block für `api.keller.schuelerunion-vorarlberg.at` steht die Sperre für `/_/` und `/api/admins`. Dort
`/api/collections/_superusers* /api/collections/pbc_3142635823*` ergänzen (Name und interne ID). Sieht die Zeile z. B. so aus:

```
@gesperrt path /_/* /api/admins*
```

wird sie zu:

```
@gesperrt path /_/* /api/admins* /api/collections/_superusers* /api/collections/pbc_3142635823*
```

Speichern mit **Strg+O**, Enter, **Strg+X**. Dann:

```
caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://api.keller.schuelerunion-vorarlberg.at/api/collections/_superusers/auth-with-password
```

Die letzte Zeile muss `403` ausgeben. Sieht deine Caddyfile anders aus, schick mir den Block (ohne
Passwörter), dann sage ich dir die genaue Zeile.

## 8. In der App testen

Auf dem Handy oder am Mac in der App:

1. Abmelden und neu anmelden (als Admin mit 2FA-Code, falls eingerichtet).
2. Eine Kleinigkeit entnehmen und gleich wieder zurückgeben.
3. Im Admin-Bereich die Kontenliste öffnen.
4. Unter Wartung den Wartungsmodus einmal ein- und wieder ausschalten.
5. Mit einem Mitglieds-Konto anmelden und etwas buchen.

Das Dashboard öffnest du wie bisher über den SSH-Tunnel (`ssh -L 8091:127.0.0.1:8091 …`, dann
`http://localhost:8091/_/`). Es sieht in der neuen Version etwas anders aus, dein Zugang gilt weiter.

## 9. Aufräumen (nach ein paar Tagen ohne Probleme)

```
rm -rf /root/pb_update
```

Die Sicherung `/root/pb_inventur_vor_0.40` noch ein paar Wochen behalten.

## Falls etwas schiefgeht: zurück auf 0.22

```
systemctl stop pocketbase-inventur
rm -rf /opt/pb_inventur
cp -a /root/pb_inventur_vor_0.40 /opt/pb_inventur
systemctl start pocketbase-inventur
systemctl status pocketbase-inventur --no-pager
```

Damit ist alles wie vor Schritt 5: alte Version, alte Server-Dateien, alte Daten. Buchungen, die nach dem
Update gemacht wurden, sind dann nur noch auf den Handys und gehen beim nächsten Abgleich wieder hoch. Die
App funktioniert auch mit dem alten Server.
