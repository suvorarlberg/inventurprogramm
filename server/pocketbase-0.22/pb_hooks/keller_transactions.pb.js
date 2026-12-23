/// <reference path="../pb_data/types.d.ts" />

// Für PocketBase 0.22 (Keller-Server). Schützt das Logbuch (keller_transactions):
// - Buchungen anlegen dürfen alle Angemeldeten. Der Server merkt sich, wer sie angelegt hat (created_by).
// - Mitglieder dürfen an Buchungen nur ändern, was beim Zurückgeben anfällt (Status, was zurück ist).
// - Löschen (Buchung rückgängig machen) dürfen Mitglieder nur ihre eigenen Buchungen, Admins alle.
// Die Regeln stehen in keller_rights.js. PocketBase führt jeden Handler in einem eigenen Kontext aus,
// deshalb wird das Modul im Handler geladen. Braucht die Migration 1796300000_keller_security.js.

onRecordBeforeCreateRequest((e) => {
  const auth = $apis.requestInfo(e.httpContext).authRecord;
  e.record.set("created_by", auth ? auth.id : "");
}, "keller_transactions");

onRecordBeforeUpdateRequest((e) => {
  const rights = require(`${__hooks}/keller_rights.js`);
  const info = $apis.requestInfo(e.httpContext);
  const old = $app.dao().findRecordById("keller_transactions", e.record.id);
  // Wer eine Buchung angelegt hat, ändert niemand
  e.record.set("created_by", old.getString("created_by"));
  if (info.admin) return;
  const auth = info.authRecord;
  if (auth && auth.getString("role") === "admin") return;

  const error = rights.checkMemberTransactionUpdate(
    rights.parsePayload(old.getString("payload")),
    rights.parsePayload(e.record.getString("payload")),
  );
  if (error) throw new ForbiddenError(error);
  rights.keepColumns(e.record, old, rights.FIXED_TX_COLUMNS);
}, "keller_transactions");

onRecordBeforeDeleteRequest((e) => {
  const info = $apis.requestInfo(e.httpContext);
  if (info.admin) return;
  const auth = info.authRecord;
  if (auth && auth.getString("role") === "admin") return;
  const owner = e.record.getString("created_by");
  if (auth && owner && owner === auth.id) return;
  throw new ForbiddenError("Nur Admins dürfen Buchungen anderer löschen.");
}, "keller_transactions");
