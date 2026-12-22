/// <reference path="../pb_data/types.d.ts" />

// Für PocketBase 0.40 (Keller-Server). Schützt Artikel und Einstellungen in keller_items:
// - Artikel löschen dürfen nur Admins. Anlegen auch Mitglieder mit dem Recht „Neue Artikel anlegen“.
// - Mitglieder dürfen an Artikeln nur ändern, was beim Buchen und im Keller anfällt
//   (Bestand, MHD, Stellplatz, Kiste, Füllstand). Name, Kategorie, Einheiten usw. nur Admins.
// - Die gemeinsamen Einstellungen (Rechte, Kategorien, Namen) ändern nur Admins. Mitglieder dürfen
//   dort nur die Kellerlisten speichern.
// Die Regeln selbst stehen in keller_rights.js. Wichtig: PocketBase führt jeden Handler in einem
// eigenen Kontext aus. Deshalb wird das Modul in jedem Handler neu geladen.

onRecordCreateRequest((e) => {
  const rights = require(`${__hooks}/keller_rights.js`);
  const auth = e.auth;
  if (e.hasSuperuserAuth() || (auth && auth.getString("role") === "admin")) return e.next();
  if (auth && typeof rights.memberMayCreateItems === "function") {
    let config = null;
    try {
      config = rights.parsePayload($app.findRecordById("keller_items", rights.CONFIG_ID).getString("payload"));
    } catch (_) {
      config = null;
    }
    if (rights.memberMayCreateItems(config, auth.id, e.record.id)) {
      if (rights.isReservedItem(e.record.getString("name"), e.record.getString("category"))) {
        throw new ForbiddenError("Dieser Name ist für die Einstellungen reserviert.");
      }
      return e.next();
    }
  }
  throw new ForbiddenError("Neue Artikel dürfen nur Admins und Mitglieder mit diesem Recht anlegen.");
}, "keller_items");

onRecordDeleteRequest((e) => {
  const auth = e.auth;
  if (e.hasSuperuserAuth() || (auth && auth.getString("role") === "admin")) return e.next();
  throw new ForbiddenError("Nur Admins dürfen Artikel löschen.");
}, "keller_items");

onRecordUpdateRequest((e) => {
  const rights = require(`${__hooks}/keller_rights.js`);
  const auth = e.auth;
  if (e.hasSuperuserAuth() || (auth && auth.getString("role") === "admin")) return e.next();

  const error = rights.checkMemberUpdate(
    e.record.id,
    rights.parsePayload(e.record.original().getString("payload")),
    rights.parsePayload(e.record.getString("payload")),
  );
  if (error) throw new ForbiddenError(error);
  rights.keepColumns(e.record, e.record.original(), rights.FIXED_ITEM_COLUMNS);
  e.next();
}, "keller_items");
