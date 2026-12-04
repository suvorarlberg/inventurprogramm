/// <reference path="../pb_data/types.d.ts" />

// Für PocketBase 0.22 (Keller-Server). Schützt Artikel und Einstellungen in keller_items:
// - Artikel anlegen und löschen dürfen nur Admins.
// - Mitglieder dürfen an Artikeln nur ändern, was beim Buchen und im Keller anfällt
//   (Bestand, MHD, Stellplatz, Kiste, Füllstand). Name, Kategorie, Einheiten usw. nur Admins.
// - Die gemeinsamen Einstellungen (Rechte, Kategorien, Namen) ändern nur Admins. Mitglieder dürfen
//   dort nur die Kellerlisten speichern.
// Die Regeln selbst stehen in keller_rights.js. Wichtig: PocketBase führt jeden Handler in einem
// eigenen Kontext aus. Deshalb wird das Modul in jedem Handler neu geladen.

onRecordBeforeCreateRequest((e) => {
  const info = $apis.requestInfo(e.httpContext);
  if (info.admin) return;
  const auth = info.authRecord;
  if (auth && auth.getString("role") === "admin") return;
  throw new ForbiddenError("Nur Admins dürfen Artikel anlegen.");
}, "keller_items");

onRecordBeforeDeleteRequest((e) => {
  const info = $apis.requestInfo(e.httpContext);
  if (info.admin) return;
  const auth = info.authRecord;
  if (auth && auth.getString("role") === "admin") return;
  throw new ForbiddenError("Nur Admins dürfen Artikel löschen.");
}, "keller_items");

onRecordBeforeUpdateRequest((e) => {
  const rights = require(`${__hooks}/keller_rights.js`);
  const info = $apis.requestInfo(e.httpContext);
  if (info.admin) return;
  const auth = info.authRecord;
  if (auth && auth.getString("role") === "admin") return;

  const old = $app.dao().findRecordById("keller_items", e.record.id);
  const error = rights.checkMemberUpdate(
    e.record.id,
    rights.parsePayload(old.getString("payload")),
    rights.parsePayload(e.record.getString("payload")),
  );
  if (error) throw new ForbiddenError(error);
}, "keller_items");
