/// <reference path="../pb_data/types.d.ts" />

// Für PocketBase 0.40 (Keller-Server), braucht keller_mail.js und die Migration 1798100000_keller_mail.js.
// - Einladung und „Passwort vergessen“ per E-Mail, nur an Adressen, die ein Admin bestätigt hat (realEmail).
// - Admin-Konten bekommen nie einen Link, ihr Passwort ändert der Superuser im Dashboard.
// - Solange im Dashboard kein Mailserver eingetragen ist, meldet /api/keller/mail „enabled: false“,
//   und die App zeigt nichts davon an.

// Kann der Server E-Mails senden? Die Anmeldeseite fragt das, deshalb ohne Anmeldung.
routerAdd("GET", "/api/keller/mail", (e) => e.json(200, { enabled: $app.settings().smtp.enabled }));

// Einladung an ein oder mehrere Mitglieder senden. Nur für Admins.
routerAdd(
  "POST",
  "/api/keller/invite",
  (e) => {
    const mail = require(`${__hooks}/keller_mail.js`);
    if (e.auth.getString("role") !== "admin" || e.auth.getBool("isDisabled")) {
      throw new ForbiddenError("Nur für Admins.");
    }
    const settings = $app.settings();
    if (!settings.smtp.enabled) throw new BadRequestError("Kein Mailserver eingetragen.");
    const ids = (e.requestInfo().body || {}).ids;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 20) {
      throw new BadRequestError("1 bis 20 Konten angeben.");
    }

    const results = [];
    for (const rawId of ids) {
      const id = String(rawId);
      let user = null;
      try {
        user = $app.findRecordById("users", id);
      } catch (_) {
        results.push({ id: id, sent: false, reason: "missing" });
        continue;
      }
      const account = {
        name: user.getString("name"),
        email: user.email(),
        role: user.getString("role"),
        isDisabled: user.getBool("isDisabled"),
        realEmail: user.getBool("realEmail"),
      };
      // Wer schon ein eigenes Passwort hat, nimmt „Passwort vergessen“
      const reason =
        mail.mailBlockedReason(account) || (user.getBool("mustChangePassword") ? "" : "has_password");
      if (reason) {
        results.push({ id: id, sent: false, reason: reason });
        continue;
      }
      try {
        // Wie der Link bei „Passwort vergessen“, gilt aber länger. Ein neues Passwort macht ihn ungültig.
        const collection = user.collection();
        const token = $security.createJWT(
          { type: "passwordReset", id: user.id, collectionId: collection.id, email: account.email },
          user.tokenKey() + collection.passwordResetToken.secret,
          mail.INVITE_DAYS * 24 * 60 * 60,
        );
        const content = mail.inviteMail(account, token);
        $app.newMailClient().send(
          new MailerMessage({
            from: { name: settings.meta.senderName, address: settings.meta.senderAddress },
            to: [{ address: account.email }],
            subject: content.subject,
            html: content.html,
          }),
        );
        results.push({ id: id, sent: true });
      } catch (err) {
        $app.logger().error("Einladung nicht gesendet", "user", id, "error", String(err));
        results.push({ id: id, sent: false, reason: "failed" });
      }
    }
    return e.json(200, { results: results });
  },
  $apis.requireAuth("users"),
);

// „Passwort vergessen“: Die Antwort ist immer gleich, damit niemand erfährt, welche Konten es gibt
onRecordRequestPasswordResetRequest((e) => {
  const mail = require(`${__hooks}/keller_mail.js`);
  const user = e.record;
  const reason = mail.mailBlockedReason({
    email: user.email(),
    role: user.getString("role"),
    isDisabled: user.getBool("isDisabled"),
    realEmail: user.getBool("realEmail"),
  });
  if (reason) return e.noContent(204);
  e.next();
}, "users");

// Diese E-Mails von PocketBase benutzt die App nicht. Ihre Links führen auf das gesperrte Dashboard.
onRecordRequestVerificationRequest((e) => e.noContent(204), "users");
onRecordRequestEmailChangeRequest((e) => {
  throw new ForbiddenError("Die E-Mail-Adresse ändert ein Admin.");
}, "users");

// Hinweis auf eine Anmeldung von einem neuen Gerät: nur an bestätigte Adressen
onMailerRecordAuthAlertSend((e) => {
  if (e.record.getBool("realEmail")) e.next();
}, "users");
