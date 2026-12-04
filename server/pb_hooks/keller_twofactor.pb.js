/// <reference path="../pb_data/types.d.ts" />

// Für PocketBase 0.22 (Keller-Server). Anmeldung mit Code (2FA) für Admins, wie in SiP:
// - Wer 2FA eingerichtet hat, braucht beim Anmelden zusätzlich den 6-stelligen Code aus einer
//   Authenticator-App. Die App schickt ihn im Header X-SiP-2FA.
// - Antworten: data.kellerCodeRequired (Code fehlt), data.kellerCodeInvalid (falsch oder schon benutzt),
//   data.kellerCodeLocked (5 falsche Codes, 15 Minuten gesperrt).
// - Einrichten und Ausschalten über /api/keller/2fa/… (nur angemeldet, Einrichten nur für Admins).
// Notfall (Handy verloren): Im Dashboard in keller_totp den Eintrag des Kontos löschen.
// Die Codes rechnet keller_totp.js. Braucht die Migration 1796300000_keller_security.js.

onRecordBeforeAuthWithPasswordRequest((e) => {
  const totp = require(`${__hooks}/keller_totp.js`);
  const user = e.record;
  if (!user || !user.validatePassword(e.password)) return;
  let entry = null;
  try {
    entry = $app.dao().findFirstRecordByData("keller_totp", "user", user.id);
  } catch (_) {
    return; // keine 2FA eingerichtet
  }
  if (!entry.getBool("enabled")) return;

  const now = Date.now();
  if (entry.getFloat("lockedUntil") > now) {
    throw new BadRequestError("Zu viele falsche Codes.", { kellerCodeLocked: "true" });
  }
  const code = e.httpContext.request().header.get("X-SiP-2FA");
  if (!code) throw new BadRequestError("Code nötig.", { kellerCodeRequired: "true" });

  const step = totp.verifyCode(entry.getString("secret"), code, now, entry.getFloat("lastStep"));
  if (step < 0) {
    const fails = entry.getFloat("fails") + 1;
    if (fails >= 5) {
      entry.set("fails", 0);
      entry.set("lockedUntil", now + 15 * 60 * 1000);
    } else {
      entry.set("fails", fails);
    }
    $app.dao().saveRecord(entry);
    throw new BadRequestError("Code stimmt nicht.", { kellerCodeInvalid: "true" });
  }
  entry.set("lastStep", step);
  entry.set("fails", 0);
  $app.dao().saveRecord(entry);
}, "users");

// Ist 2FA für das eigene Konto eingeschaltet?
routerAdd(
  "GET",
  "/api/keller/2fa",
  (c) => {
    const user = c.get("authRecord");
    let enabled = false;
    try {
      enabled = $app.dao().findFirstRecordByData("keller_totp", "user", user.id).getBool("enabled");
    } catch (_) {
      enabled = false;
    }
    return c.json(200, { enabled: enabled });
  },
  $apis.requireRecordAuth("users"),
);

// Schritt 1: neues Geheimnis erzeugen. Gilt erst nach Schritt 2.
routerAdd(
  "POST",
  "/api/keller/2fa/setup",
  (c) => {
    const totp = require(`${__hooks}/keller_totp.js`);
    const user = c.get("authRecord");
    if (user.getString("role") !== "admin") {
      return c.json(403, { code: 403, message: "Nur für Admins.", kellerTwoFactor: "admin_only" });
    }
    let entry = null;
    try {
      entry = $app.dao().findFirstRecordByData("keller_totp", "user", user.id);
    } catch (_) {
      entry = new Record($app.dao().findCollectionByNameOrId("keller_totp"));
      entry.set("user", user.id);
    }
    if (entry.getBool("enabled")) {
      return c.json(400, { code: 400, message: "Schon eingerichtet.", kellerTwoFactor: "already" });
    }
    const secret = $security.randomStringWithAlphabet(32, totp.BASE32);
    entry.set("secret", secret);
    entry.set("enabled", false);
    entry.set("lastStep", 0);
    entry.set("fails", 0);
    entry.set("lockedUntil", 0);
    $app.dao().saveRecord(entry);
    return c.json(200, { secret: secret, uri: totp.otpauthUri(secret, user.email(), "Vereinskeller") });
  },
  $apis.requireRecordAuth("users"),
);

// Schritt 2: mit dem ersten Code aus der App bestätigen, dann ist 2FA eingeschaltet
routerAdd(
  "POST",
  "/api/keller/2fa/enable",
  (c) => {
    const totp = require(`${__hooks}/keller_totp.js`);
    const user = c.get("authRecord");
    const data = $apis.requestInfo(c).data || {};
    let entry = null;
    try {
      entry = $app.dao().findFirstRecordByData("keller_totp", "user", user.id);
    } catch (_) {
      return c.json(400, { code: 400, message: "Erst einrichten.", kellerTwoFactor: "missing" });
    }
    const step = totp.verifyCode(entry.getString("secret"), data.code, Date.now(), 0);
    if (step < 0) {
      return c.json(400, { code: 400, message: "Code stimmt nicht.", kellerTwoFactor: "invalid" });
    }
    entry.set("enabled", true);
    entry.set("lastStep", step);
    entry.set("fails", 0);
    $app.dao().saveRecord(entry);
    return c.json(200, { enabled: true });
  },
  $apis.requireRecordAuth("users"),
);

// Ausschalten, nur mit einem gültigen Code
routerAdd(
  "POST",
  "/api/keller/2fa/disable",
  (c) => {
    const totp = require(`${__hooks}/keller_totp.js`);
    const user = c.get("authRecord");
    const data = $apis.requestInfo(c).data || {};
    let entry = null;
    try {
      entry = $app.dao().findFirstRecordByData("keller_totp", "user", user.id);
    } catch (_) {
      return c.json(200, { enabled: false });
    }
    if (entry.getBool("enabled")) {
      const step = totp.verifyCode(entry.getString("secret"), data.code, Date.now(), entry.getFloat("lastStep"));
      if (step < 0) {
        return c.json(400, { code: 400, message: "Code stimmt nicht.", kellerTwoFactor: "invalid" });
      }
    }
    $app.dao().deleteRecord(entry);
    return c.json(200, { enabled: false });
  },
  $apis.requireRecordAuth("users"),
);
