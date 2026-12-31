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
    users.resetPasswordTemplate.subject = "Passwort für das Inventurprogramm zurücksetzen";
    users.resetPasswordTemplate.body =
      "<p>Hallo,</p>" +
      "<p>für dein Benutzerkonto im Inventurprogramm der Schülerunion Vorarlberg wurde das Zurücksetzen des Passworts angefordert. Über den folgenden Link kannst du ein neues Passwort festlegen.</p>" +
      '<p><a class="btn" href="https://keller.schuelerunion-vorarlberg.at/#passwort={TOKEN}" target="_blank" rel="noopener">Neues Passwort festlegen</a></p>' +
      "<p>Der Link ist 30 Minuten gültig und kann einmal verwendet werden. Falls du diese Anforderung nicht gestellt hast, ist nichts weiter zu tun. Dein bisheriges Passwort bleibt gültig.</p>" +
      '<p>Bei Fragen wende dich bitte an <a href="mailto:it.vorarlberg@schuelerunion.at">it.vorarlberg@schuelerunion.at</a>.</p>' +
      "<p>Freundliche Grüße<br>Schülerunion Vorarlberg</p>";
    users.passwordResetToken.duration = 30 * 60;
    users.authAlert.emailTemplate.subject = "Neue Anmeldung in deinem Benutzerkonto";
    users.authAlert.emailTemplate.body =
      "<p>Hallo,</p>" +
      "<p>in deinem Benutzerkonto im Inventurprogramm der Schülerunion Vorarlberg wurde eine Anmeldung von einem neuen Gerät oder Standort festgestellt:</p>" +
      "<p><em>{ALERT_INFO}</em></p>" +
      "<p>Falls du dich selbst angemeldet hast, ist nichts weiter zu tun. Andernfalls ändere bitte umgehend dein Passwort und informiere die Administration.</p>" +
      '<p>Bei Fragen wende dich bitte an <a href="mailto:it.vorarlberg@schuelerunion.at">it.vorarlberg@schuelerunion.at</a>.</p>' +
      "<p>Freundliche Grüße<br>Schülerunion Vorarlberg</p>";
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
