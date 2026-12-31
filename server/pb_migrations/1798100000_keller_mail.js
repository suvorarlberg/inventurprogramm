/// <reference path="../pb_data/types.d.ts" />
// Für PocketBase 0.40 (Keller-Server), läuft nicht mit 0.22. Einladung und „Passwort vergessen“ per E-Mail:
// - Feld realEmail in `users`: Hinter der Adresse steckt ein echtes Postfach (setzt ein Admin in der App).
//   Nur solche Konten bekommen E-Mails.
// - Deutsche Texte für „Passwort vergessen“ und den Hinweis auf eine Anmeldung von einem neuen Gerät.
// - Von einer Internetadresse höchstens 5 Anforderungen und 10 Passwort-Änderungen per Link in 5 Minuten.
// Den Mailserver trägt man danach im Dashboard ein (server/README.md). Rückgängig: `migrate down`.

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    if (!users.fields.getByName("realEmail")) {
      users.fields.add(new BoolField({ name: "realEmail" }));
    }
    users.resetPasswordTemplate.subject = "Neues Passwort für das Inventurprogramm";
    users.resetPasswordTemplate.body =
      "<p>Hallo,</p>" +
      "<p>für dein Konto im Inventurprogramm wurde ein neues Passwort angefordert. Lege es über den Knopf fest.</p>" +
      '<p><a class="btn" href="https://keller.schuelerunion-vorarlberg.at/#passwort={TOKEN}" target="_blank" rel="noopener">Passwort festlegen</a></p>' +
      "<p>Der Link gilt 30 Minuten. Hast du das nicht angefordert, kannst du diese E-Mail ignorieren. Dein Passwort bleibt dann gleich.</p>" +
      "<p>Schülerunion Vorarlberg</p>";
    users.passwordResetToken.duration = 30 * 60;
    users.authAlert.emailTemplate.subject = "Neue Anmeldung im Inventurprogramm";
    users.authAlert.emailTemplate.body =
      "<p>Hallo,</p>" +
      "<p>bei deinem Konto im Inventurprogramm gab es eine Anmeldung von einem neuen Gerät oder Ort:</p>" +
      "<p><em>{ALERT_INFO}</em></p>" +
      "<p>Warst du das, musst du nichts tun. Wenn nicht, ändere gleich dein Passwort und sag den Admins Bescheid.</p>" +
      "<p>Schülerunion Vorarlberg</p>";
    app.save(users);

    const settings = app.settings();
    const own = [
      { label: "*:requestPasswordReset", audience: "", duration: 300, maxRequests: 5 },
      { label: "*:confirmPasswordReset", audience: "", duration: 300, maxRequests: 10 },
    ];
    const kept = JSON.parse(JSON.stringify(settings.rateLimits.rules)).filter(
      (rule) => !own.some((o) => o.label === rule.label),
    );
    settings.rateLimits.rules = own.concat(kept);
    app.save(settings);
  },
  (app) => {
    // Das Feld realEmail und die Texte bleiben, ohne die Hooks haben sie keine Wirkung
    const settings = app.settings();
    settings.rateLimits.rules = JSON.parse(JSON.stringify(settings.rateLimits.rules)).filter(
      (rule) => rule.label !== "*:requestPasswordReset" && rule.label !== "*:confirmPasswordReset",
    );
    app.save(settings);
  },
);
