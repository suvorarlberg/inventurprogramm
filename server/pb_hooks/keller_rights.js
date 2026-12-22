// Regeln, was Mitglieder an Artikeln und Einstellungen ändern dürfen. Wird von keller_rights.pb.js
// geladen und in der App mit Vitest getestet (2_code/src/__tests__/serverRights.test.ts).
// Admins (Rolle „admin“) und der Superuser dürfen alles.

/** Datensatz mit den gemeinsamen Einstellungen in keller_items */
const CONFIG_ID = "kellerconfig000";

/** Diese Felder eines Artikels ändern Mitglieder beim Buchen, in der Inventur und im Keller (MHD, Stellplatz, Kiste) */
const MEMBER_ITEM_FIELDS = ["quantity", "updatedAt", "expiryDate", "location", "parentItemId", "openPackLevel"];

/** Diese Felder der Einstellungen dürfen Mitglieder ändern (Kellerlisten) */
const MEMBER_CONFIG_FIELDS = ["projectLists", "updatedAt"];

/** JSON mit sortierten Schlüsseln, damit die Reihenfolge keinen Unterschied macht */
function stable(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value === undefined ? null : value);
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stable(value[k])).join(",") + "}";
}

/** Vergleicht zwei Objekte ohne die erlaubten Felder */
function sameExcept(before, after, allowed) {
  const strip = (obj) => {
    const copy = {};
    for (const key of Object.keys(obj || {})) {
      if (allowed.indexOf(key) === -1) copy[key] = obj[key];
    }
    return copy;
  };
  return stable(strip(before)) === stable(strip(after));
}

/** Gibt eine Fehlermeldung zurück, wenn ein Mitglied diese Änderung nicht machen darf, sonst null */
function checkMemberUpdate(recordId, before, after) {
  if (recordId === CONFIG_ID) {
    return sameExcept(before, after, MEMBER_CONFIG_FIELDS)
      ? null
      : "Nur Admins dürfen die Einstellungen ändern.";
  }
  // Inventur: Bei Leihgeräten ist der Mindestbestand der gezählte Bestand
  const allowed = MEMBER_ITEM_FIELDS.slice();
  if (after && after.isReturnable && after.minStock === after.quantity) allowed.push("minStock");
  return sameExcept(before, after, allowed) ? null : "Nur Admins dürfen Artikel bearbeiten.";
}

/**
 * Darf ein Mitglied neue Artikel anlegen? Steht in den gemeinsamen Einstellungen: Recht der Rolle
 * „Mitglied“ (memberPermissions.canCreateItems) oder eine Ausnahme für das Konto (memberOverrides).
 */
function memberMayCreateItems(config, userId, recordId) {
  if (recordId === CONFIG_ID) return false;
  if (!config) return false;
  const own = config.memberOverrides && userId ? config.memberOverrides[userId] : null;
  if (own && typeof own.canCreateItems === "boolean") return own.canCreateItems;
  return Boolean(config.memberPermissions && config.memberPermissions.canCreateItems);
}

/**
 * Eigene Spalten neben dem payload. Die App ändert sie als Mitglied nie, deshalb setzt der Server sie
 * auf den alten Wert zurück, statt abzulehnen. So bleibt keine Buchung einer älteren App-Version hängen.
 */
const FIXED_ITEM_COLUMNS = ["name", "category"];
const FIXED_TX_COLUMNS = ["type", "timestamp"];

/** Setzt die angegebenen Spalten eines Datensatzes auf den Stand vor der Änderung */
function keepColumns(record, old, columns) {
  for (const column of columns) record.set(column, old.get(column));
}

/** Namen mit „__“ und die Kategorie „__system__“ gehören den gemeinsamen Einstellungen */
function isReservedItem(name, category) {
  return String(name || "").trim().indexOf("__") === 0 || String(category || "").trim() === "__system__";
}

/** Diese Angaben einer Buchung ändern Mitglieder beim Zurückgeben (offen, teilweise, erledigt) */
const MEMBER_TX_FIELDS = ["status", "synced", "returnCredits"];
/** Diese Angaben einer Position ändern Mitglieder beim Zurückgeben */
const MEMBER_TX_LINE_FIELDS = ["returnedQuantity", "settled"];

/**
 * Prüft, ob ein Mitglied eine Buchung so ändern darf. Erlaubt ist nur, was beim Zurückgeben zu einer
 * Entnahme anfällt: Status und wie viel pro Position zurück ist. Alles andere nur Admins.
 */
function checkMemberTransactionUpdate(before, after) {
  const message = "Nur Admins dürfen Buchungen ändern.";
  if (!before || !after) return message;
  const linesBefore = Array.isArray(before.items) ? before.items : [];
  const linesAfter = Array.isArray(after.items) ? after.items : [];
  if (linesBefore.length !== linesAfter.length) return message;
  for (let i = 0; i < linesBefore.length; i++) {
    if (!sameExcept(linesBefore[i], linesAfter[i], MEMBER_TX_LINE_FIELDS)) return message;
  }
  const rest = (tx) => {
    const copy = {};
    for (const key of Object.keys(tx)) if (key !== "items") copy[key] = tx[key];
    return copy;
  };
  return sameExcept(rest(before), rest(after), MEMBER_TX_FIELDS) ? null : message;
}

/** Liest das JSON-Feld payload eines Datensatzes, auch wenn es leer oder kaputt ist */
function parsePayload(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

module.exports = {
  CONFIG_ID,
  MEMBER_ITEM_FIELDS,
  MEMBER_CONFIG_FIELDS,
  FIXED_ITEM_COLUMNS,
  FIXED_TX_COLUMNS,
  keepColumns,
  isReservedItem,
  MEMBER_TX_FIELDS,
  MEMBER_TX_LINE_FIELDS,
  checkMemberUpdate,
  memberMayCreateItems,
  checkMemberTransactionUpdate,
  parsePayload,
};
