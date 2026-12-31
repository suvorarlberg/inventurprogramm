/// <reference path="../pb_data/types.d.ts" />

// Für PocketBase 0.40 (Keller-Server). Die Fassung für 0.22 liegt in server/pocketbase-0.22. Anmeldung mit Code (2FA) für Admins, wie in SiP:
// - Wer 2FA eingerichtet hat, braucht beim Anmelden zusätzlich den 6-stelligen Code aus einer
//   Authenticator-App. Die App schickt ihn im Header X-SiP-2FA.
// - Antworten: data.kellerCodeRequired (Code fehlt), data.kellerCodeInvalid (falsch oder schon benutzt),
//   data.kellerCodeLocked (5 falsche Codes, 15 Minuten gesperrt).
// - Einrichten und Ausschalten über /api/keller/2fa/… (nur angemeldet, Einrichten nur für Admins).
// Notfall (Handy verloren): Im Dashboard in keller_totp den Eintrag des Kontos löschen.
// Die Codes rechnet keller_totp.js. Braucht die Migration 1796300000_keller_security.js.

onRecordAuthWithPasswordRequest((e) => {
  const totp = require(`${__hooks}/keller_totp.js`);
  const user = e.record;
  if (!user || !user.validatePassword(e.password)) return e.next();
  let entry = null;
  try {
    entry = $app.findFirstRecordByData("keller_totp", "user", user.id);
  } catch (_) {
    return e.next(); // keine 2FA eingerichtet
  }
  if (!entry.getBool("enabled")) return e.next();

  const now = Date.now();
  if (entry.getFloat("lockedUntil") > now) {
    throw new BadRequestError("Zu viele falsche Codes.", { kellerCodeLocked: "true" });
  }
  // Header X-SiP-2FA, in requestInfo kleingeschrieben und mit _ statt -
  const code = (e.requestInfo().headers || {})["x_sip_2fa"];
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
    $app.save(entry);
    throw new BadRequestError("Code stimmt nicht.", { kellerCodeInvalid: "true" });
  }
  entry.set("lastStep", step);
  entry.set("fails", 0);
  $app.save(entry);
  e.next();
}, "users");

// Wird ein Konto gelöscht, verschwindet auch sein 2FA-Geheimnis (so steht es in der Datenschutzerklärung).
// Erst nach dem Löschen: Schlägt es fehl, bleibt die 2FA des Kontos eingeschaltet.
onRecordAfterDeleteSuccess((e) => {
  let entry = null;
  try {
    entry = e.app.findFirstRecordByData("keller_totp", "user", e.record.id);
  } catch (_) {
    // keine 2FA eingerichtet
  }
  if (entry) e.app.delete(entry);
  e.next();
}, "users");

// Ist 2FA für das eigene Konto eingeschaltet?
routerAdd(
  "GET",
  "/api/keller/2fa",
  (e) => {
    const user = e.auth;
    let enabled = false;
    try {
      enabled = $app.findFirstRecordByData("keller_totp", "user", user.id).getBool("enabled");
    } catch (_) {
      enabled = false;
    }
    return e.json(200, { enabled: enabled });
  },
  $apis.requireAuth("users"),
);

// Schritt 1: neues Geheimnis erzeugen. Gilt erst nach Schritt 2.
routerAdd(
  "POST",
  "/api/keller/2fa/setup",
  (e) => {
    const totp = require(`${__hooks}/keller_totp.js`);
    const user = e.auth;
    if (user.getString("role") !== "admin") {
      return e.json(403, { code: 403, message: "Nur für Admins.", kellerTwoFactor: "admin_only" });
    }
    let entry = null;
    try {
      entry = $app.findFirstRecordByData("keller_totp", "user", user.id);
    } catch (_) {
      entry = new Record($app.findCollectionByNameOrId("keller_totp"));
      entry.set("user", user.id);
    }
    if (entry.getBool("enabled")) {
      return e.json(400, { code: 400, message: "Schon eingerichtet.", kellerTwoFactor: "already" });
    }
    const secret = $security.randomStringWithAlphabet(32, totp.BASE32);
    entry.set("secret", secret);
    entry.set("enabled", false);
    entry.set("lastStep", 0);
    entry.set("fails", 0);
    entry.set("lockedUntil", 0);
    $app.save(entry);
    return e.json(200, { secret: secret, uri: totp.otpauthUri(secret, user.email(), "Vereinskeller") });
  },
  $apis.requireAuth("users"),
);

// Schritt 2: mit dem ersten Code aus der App bestätigen, dann ist 2FA eingeschaltet
routerAdd(
  "POST",
  "/api/keller/2fa/enable",
  (e) => {
    const totp = require(`${__hooks}/keller_totp.js`);
    const user = e.auth;
    const data = e.requestInfo().body || {};
    let entry = null;
    try {
      entry = $app.findFirstRecordByData("keller_totp", "user", user.id);
    } catch (_) {
      return e.json(400, { code: 400, message: "Erst einrichten.", kellerTwoFactor: "missing" });
    }
    const step = totp.verifyCode(entry.getString("secret"), data.code, Date.now(), 0);
    if (step < 0) {
      return e.json(400, { code: 400, message: "Code stimmt nicht.", kellerTwoFactor: "invalid" });
    }
    entry.set("enabled", true);
    entry.set("lastStep", step);
    entry.set("fails", 0);
    $app.save(entry);
    return e.json(200, { enabled: true });
  },
  $apis.requireAuth("users"),
);

// Ausschalten, nur mit einem gültigen Code
routerAdd(
  "POST",
  "/api/keller/2fa/disable",
  (e) => {
    const totp = require(`${__hooks}/keller_totp.js`);
    const user = e.auth;
    const data = e.requestInfo().body || {};
    let entry = null;
    try {
      entry = $app.findFirstRecordByData("keller_totp", "user", user.id);
    } catch (_) {
      return e.json(200, { enabled: false });
    }
    if (entry.getBool("enabled")) {
      const step = totp.verifyCode(entry.getString("secret"), data.code, Date.now(), entry.getFloat("lastStep"));
      if (step < 0) {
        return e.json(400, { code: 400, message: "Code stimmt nicht.", kellerTwoFactor: "invalid" });
      }
    }
    $app.delete(entry);
    return e.json(200, { enabled: false });
  },
  $apis.requireAuth("users"),
);
