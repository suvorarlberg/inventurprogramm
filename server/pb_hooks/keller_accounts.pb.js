/// <reference path="../pb_data/types.d.ts" />

// Für PocketBase 0.40 (Keller-Server). Konten wie in SiP:
// - Setzt jemand anderes (Admin oder Superuser) das Passwort eines Mitglieds, ist es nur vorläufig.
//   Mit einem vorläufigen Passwort gibt es keine Anmeldung, nur die Aufforderung, es zu ändern.
// - Gesperrte Konten können sich nicht anmelden und ihre Anmeldung nicht verlängern.
// - Admin-Passwörter lassen sich nicht über einen Link per E-Mail zurücksetzen.
// Die Antworten tragen den Grund als Schlüssel in `data`, z. B. data.kellerPassword. Die App liest ihn aus.
// Die Fassung für PocketBase 0.22 liegt in server/pocketbase-0.22 (nur für den Rückweg).

// Wichtig: PocketBase führt jeden Handler in einem eigenen Kontext aus. Variablen außerhalb eines
// Handlers sind darin nicht sichtbar, deshalb lädt jeder keller_mail.js (Grenzwerte für Passwörter) selbst.

onRecordCreateRequest((e) => {
  e.record.set("mustChangePassword", e.record.getString("role") !== "admin");
  e.next();
}, "users");

onRecordUpdateRequest((e) => {
  const body = e.requestInfo().body || {};
  if (body.password) e.record.set("mustChangePassword", e.record.getString("role") !== "admin");
  e.next();
}, "users");

onRecordAuthWithPasswordRequest((e) => {
  const user = e.record;
  // Falsche Angaben behandelt PocketBase selbst, damit niemand erfährt, welche Konten es gibt
  if (user && user.validatePassword(e.password)) {
    if (user.getBool("isDisabled")) {
      throw new ForbiddenError("Dieses Konto ist gesperrt.", { kellerDisabled: "true" });
    }
    if (user.getString("role") !== "admin" && user.getBool("mustChangePassword")) {
      throw new BadRequestError("Passwort ändern.", { kellerPassword: "change_required" });
    }
  }
  e.next();
}, "users");

onRecordAuthRefreshRequest((e) => {
  if (e.record && e.record.getBool("isDisabled")) {
    throw new ForbiddenError("Dieses Konto ist gesperrt.", { kellerDisabled: "true" });
  }
  e.next();
}, "users");

// Passwort über den Link aus einer E-Mail (Einladung oder „Passwort vergessen“, siehe keller_mail.pb.js)
onRecordConfirmPasswordResetRequest((e) => {
  const mail = require(`${__hooks}/keller_mail.js`);
  if (e.record.getString("role") === "admin") {
    throw new ForbiddenError("Admin-Passwörter ändert nur der Superuser im Dashboard.");
  }
  if (e.record.getBool("isDisabled")) {
    throw new ForbiddenError("Dieses Konto ist gesperrt.", { kellerDisabled: "true" });
  }
  const problem = mail.passwordProblem(String((e.requestInfo().body || {}).password || ""));
  if (problem) throw new BadRequestError("Passwort", { kellerPassword: problem });
  e.record.set("mustChangePassword", false); // Es ist ein eigenes Passwort, kein vorläufiges
  e.next();
}, "users");

// Eigenes Passwort ändern, ohne Anmeldung, aber nur mit dem bisherigen Passwort. So ersetzt man auch
// ein vorläufiges Passwort. Danach meldet man sich mit dem neuen an.
routerAdd("POST", "/api/keller/password", (e) => {
  const mail = require(`${__hooks}/keller_mail.js`);
  const data = e.requestInfo().body || {};
  const oldPassword = String(data.oldPassword || "");
  const newPassword = String(data.newPassword || "");
  const fail = (reason) => e.json(400, { code: 400, message: "Passwort", kellerPassword: reason });

  let user = null;
  try {
    user = $app.findAuthRecordByEmail("users", String(data.identity || "").trim().toLowerCase());
  } catch (_) {
    return fail("invalid"); // Dieselbe Antwort, egal ob Konto oder Passwort nicht stimmt
  }
  if (user.getBool("isDisabled") || !user.validatePassword(oldPassword)) return fail("invalid");
  if (user.getString("role") === "admin") return fail("admin");

  const problem = mail.passwordProblem(newPassword);
  if (problem) return fail(problem);
  if (newPassword === oldPassword) return fail("same");

  user.setPassword(newPassword); // beendet auch alle bisherigen Anmeldungen
  user.set("mustChangePassword", false);
  $app.save(user);
  return e.json(200, { changed: true });
});
