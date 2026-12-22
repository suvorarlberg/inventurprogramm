/// <reference path="../pb_data/types.d.ts" />

// Für PocketBase 0.40 (Keller-Server). Schützt das Logbuch (keller_transactions):
// - Buchungen anlegen dürfen alle Angemeldeten. Der Server merkt sich, wer sie angelegt hat (created_by).
// - Mitglieder dürfen an Buchungen nur ändern, was beim Zurückgeben anfällt (Status, was zurück ist).
// - Löschen (Buchung rückgängig machen) dürfen Mitglieder nur ihre eigenen Buchungen, Admins alle.
// Die Regeln stehen in keller_rights.js. PocketBase führt jeden Handler in einem eigenen Kontext aus,
// deshalb wird das Modul im Handler geladen.

onRecordCreateRequest((e) => {
  e.record.set("created_by", e.auth ? e.auth.id : "");
  e.next();
}, "keller_transactions");

onRecordUpdateRequest((e) => {
  const rights = require(`${__hooks}/keller_rights.js`);
  const old = e.record.original();
  // Wer eine Buchung angelegt hat, ändert niemand
  e.record.set("created_by", old.getString("created_by"));
  const auth = e.auth;
  if (e.hasSuperuserAuth() || (auth && auth.getString("role") === "admin")) return e.next();

  const error = rights.checkMemberTransactionUpdate(
    rights.parsePayload(old.getString("payload")),
    rights.parsePayload(e.record.getString("payload")),
  );
  if (error) throw new ForbiddenError(error);
  rights.keepColumns(e.record, old, rights.FIXED_TX_COLUMNS);
  e.next();
}, "keller_transactions");

onRecordDeleteRequest((e) => {
  const auth = e.auth;
  if (e.hasSuperuserAuth() || (auth && auth.getString("role") === "admin")) return e.next();
  const owner = e.record.getString("created_by");
  if (auth && owner && owner === auth.id) return e.next();
  throw new ForbiddenError("Nur Admins dürfen Buchungen anderer löschen.");
}, "keller_transactions");
