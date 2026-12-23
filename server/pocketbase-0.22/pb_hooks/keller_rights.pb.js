/// <reference path="../pb_data/types.d.ts" />

// Für PocketBase 0.22 (Keller-Server). Schützt Artikel und Einstellungen in keller_items:
// - Artikel löschen dürfen nur Admins. Anlegen auch Mitglieder mit dem Recht „Neue Artikel anlegen“.
// - Mitglieder dürfen an Artikeln nur ändern, was beim Buchen und im Keller anfällt
//   (Bestand, MHD, Stellplatz, Kiste, Füllstand). Name, Kategorie, Einheiten usw. nur Admins.
// - Die gemeinsamen Einstellungen (Rechte, Kategorien, Namen) ändern nur Admins. Mitglieder dürfen
//   dort nur die Kellerlisten speichern.
// Die Regeln selbst stehen in keller_rights.js. Wichtig: PocketBase führt jeden Handler in einem
// eigenen Kontext aus. Deshalb wird das Modul in jedem Handler neu geladen.

onRecordBeforeCreateRequest((e) => {
  const rights = require(`${__hooks}/keller_rights.js`);
  const info = $apis.requestInfo(e.httpContext);
  if (info.admin) return;
  const auth = info.authRecord;
  if (auth && auth.getString("role") === "admin") return;
  // Mitglieder mit dem Recht „Neue Artikel anlegen“
  if (auth) {
    let config = null;
    try {
      const rec = $app.dao().findRecordById("keller_items", rights.CONFIG_ID);
      config = rights.parsePayload(rec.getString("payload"));
    } catch (_) {
      config = null;
    }
    if (rights.memberMayCreateItems(config, auth.id, e.record.id)) {
      if (rights.isReservedItem(e.record.getString("name"), e.record.getString("category"))) {
        throw new ForbiddenError("Dieser Name ist für die Einstellungen reserviert.");
      }
      return;
    }
  }
  throw new ForbiddenError("Neue Artikel dürfen nur Admins und Mitglieder mit diesem Recht anlegen.");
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
  rights.keepColumns(e.record, old, rights.FIXED_ITEM_COLUMNS);
}, "keller_items");
