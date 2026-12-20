/// <reference path="../pb_data/types.d.ts" />

// Für PocketBase 0.22 (Keller-Server). Konten wie in SiP:
// - Setzt jemand anderes (Admin oder Superuser) das Passwort eines Mitglieds, ist es nur vorläufig.
//   Mit einem vorläufigen Passwort gibt es keine Anmeldung, nur die Aufforderung, es zu ändern.
// - Gesperrte Konten können sich nicht anmelden und ihre Anmeldung nicht verlängern.
// - Admin-Passwörter lassen sich nicht über einen Link per E-Mail zurücksetzen.
// Die Antworten tragen den Grund als Schlüssel in `data`, z. B. data.kellerPassword. Die App liest ihn aus.

// Wichtig: PocketBase führt jeden Handler in einem eigenen Kontext aus. Variablen außerhalb eines
// Handlers sind darin nicht sichtbar, deshalb stehen die Grenzwerte direkt im Handler.

onRecordBeforeCreateRequest((e) => {
  e.record.set("mustChangePassword", e.record.getString("role") !== "admin");
}, "users");

onRecordBeforeUpdateRequest((e) => {
  const data = $apis.requestInfo(e.httpContext).data || {};
  if (data.password) e.record.set("mustChangePassword", e.record.getString("role") !== "admin");
}, "users");

onRecordBeforeAuthWithPasswordRequest((e) => {
  const user = e.record;
  // Falsche Angaben behandelt PocketBase selbst, damit niemand erfährt, welche Konten es gibt
  if (!user || !user.validatePassword(e.password)) return;
  if (user.getBool("isDisabled")) {
    throw new ForbiddenError("Dieses Konto ist gesperrt.", { kellerDisabled: "true" });
  }
  if (user.getString("role") !== "admin" && user.getBool("mustChangePassword")) {
    throw new BadRequestError("Passwort ändern", { kellerPassword: "change_required" });
  }
}, "users");

onRecordBeforeAuthRefreshRequest((e) => {
  if (e.record && e.record.getBool("isDisabled")) {
    throw new ForbiddenError("Dieses Konto ist gesperrt.", { kellerDisabled: "true" });
  }
}, "users");

onRecordBeforeConfirmPasswordResetRequest((e) => {
  if (e.record && e.record.getString("role") === "admin") {
    throw new ForbiddenError("Admin-Passwörter ändert nur der Superuser im Dashboard.");
  }
}, "users");

// Eigenes Passwort ändern, ohne Anmeldung, aber nur mit dem bisherigen Passwort. So ersetzt man auch
// ein vorläufiges Passwort. Danach meldet man sich mit dem neuen an.
routerAdd("POST", "/api/keller/password", (c) => {
  const MIN_LENGTH = 10; // Muss zu OWN_PASSWORD_MIN_LENGTH in 2_code/src/utils/auth.ts passen
  const MAX_BYTES = 70; // Längere Passwörter kann PocketBase (bcrypt) nicht vollständig prüfen
  const data = $apis.requestInfo(c).data || {};
  const oldPassword = String(data.oldPassword || "");
  const newPassword = String(data.newPassword || "");
  const fail = (reason) => c.json(400, { code: 400, message: "Passwort", kellerPassword: reason });

  let user = null;
  try {
    user = $app.dao().findAuthRecordByEmail("users", String(data.identity || "").trim().toLowerCase());
  } catch (_) {
    return fail("invalid"); // Dieselbe Antwort, egal ob Konto oder Passwort nicht stimmt
  }
  if (user.getBool("isDisabled") || !user.validatePassword(oldPassword)) return fail("invalid");
  if (user.getString("role") === "admin") return fail("admin");

  if (newPassword !== newPassword.trim()) return fail("spaces");
  if (newPassword.length < MIN_LENGTH) return fail("too_short");
  if (unescape(encodeURIComponent(newPassword)).length > MAX_BYTES) return fail("too_long");
  if (newPassword === oldPassword) return fail("same");

  user.setPassword(newPassword); // beendet auch alle bisherigen Anmeldungen
  user.set("mustChangePassword", false);
  $app.dao().saveRecord(user);
  return c.json(200, { changed: true });
});
