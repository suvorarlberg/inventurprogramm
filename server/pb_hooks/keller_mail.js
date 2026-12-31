// Gemeinsame Regeln für E-Mails an Mitglieder. Gehört zu keller_mail.pb.js und keller_accounts.pb.js.
// Reine Funktionen ohne PocketBase, damit die App sie mittesten kann (serverMail.test.ts).

const APP_LINK = "https://keller.schuelerunion-vorarlberg.at/#passwort=";
const INVITE_DAYS = 7;
const MIN_LENGTH = 10; // Muss zu OWN_PASSWORD_MIN_LENGTH in 2_code/src/utils/auth.ts passen
const MAX_BYTES = 70; // Längere Passwörter kann PocketBase (bcrypt) nicht vollständig prüfen

/**
 * Warum ein Konto keine E-Mails bekommt, sonst "". Benutzernamen sehen aus wie E-Mail-Adressen, aber
 * nicht hinter jedem steckt ein Postfach. Erst wenn ein Admin die Adresse bestätigt hat (Feld
 * realEmail), geht etwas hinaus.
 */
function mailBlockedReason(account) {
  if (account.role === "admin") return "admin";
  if (account.isDisabled) return "disabled";
  if (!account.realEmail || !account.email) return "no_address";
  return "";
}

/** Grund, warum ein neues Passwort nicht geht, sonst "" */
function passwordProblem(password) {
  if (password !== password.trim()) return "spaces";
  if (password.length < MIN_LENGTH) return "too_short";
  if (unescape(encodeURIComponent(password)).length > MAX_BYTES) return "too_long";
  return "";
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** E-Mail mit dem Link zum Festlegen des Passworts. isNew: Die Person hat noch kein eigenes Passwort. */
function inviteMail(account, token, isNew) {
  const intro = isNew
    ? "für dich wurde ein Benutzerkonto im Inventurprogramm der Schülerunion Vorarlberg eingerichtet. Bitte lege über den folgenden Link dein persönliches Passwort fest."
    : "die Anmeldung im Inventurprogramm der Schülerunion Vorarlberg erfolgt ab sofort mit deiner Vereinsadresse. Dein bisheriges Passwort bleibt gültig. Falls du es nicht mehr kennst, kannst du über den folgenden Link ein neues festlegen.";
  return {
    subject: isNew
      ? "Dein Benutzerkonto im Inventurprogramm"
      : "Änderung deiner Anmeldung im Inventurprogramm",
    html:
      `<p>Hallo ${escapeHtml(account.name)},</p>` +
      `<p>${intro}</p>` +
      `<p>Benutzername: <strong>${escapeHtml(account.email)}</strong></p>` +
      `<p><a class="btn" href="${APP_LINK}${token}" target="_blank" rel="noopener">Passwort festlegen</a></p>` +
      `<p>Der Link ist ${INVITE_DAYS} Tage gültig und kann einmal verwendet werden. Nach Ablauf kannst du auf der Anmeldeseite unter „Passwort vergessen?“ einen neuen anfordern.</p>` +
      '<p>Bei Fragen wende dich bitte an <a href="mailto:it.vorarlberg@schuelerunion.at">it.vorarlberg@schuelerunion.at</a>.</p>' +
      "<p>Freundliche Grüße<br>Schülerunion Vorarlberg</p>",
  };
}

module.exports = { APP_LINK, INVITE_DAYS, mailBlockedReason, passwordProblem, inviteMail };
