/// <reference path="../pb_data/types.d.ts" />
// Für PocketBase 0.40 (Keller-Server), läuft nicht mit 0.22. Angemeldet bleiben, bis man sich abmeldet:
// Eine Anmeldung gilt 3 Jahre statt 14 Tage (3 Jahre sind das Höchste, was PocketBase erlaubt). Die App
// verlängert sie bei jedem Öffnen mit Empfang, die Frist läuft also nur ab, wenn man sie nie öffnet.
// Sperren, Löschen und ein neues Passwort beenden eine Anmeldung weiterhin sofort.
// Rückgängig: `migrate down` setzt wieder 14 Tage.

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.authToken.duration = 94670856;
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.authToken.duration = 14 * 24 * 60 * 60;
    app.save(users);
  },
);
