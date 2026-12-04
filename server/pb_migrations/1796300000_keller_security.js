/// <reference path="../pb_data/types.d.ts" />
// Für PocketBase 0.22 (Keller-Server).
// - keller_transactions bekommt das Feld `created_by`: wer die Buchung angelegt hat. Setzt nur der Server
//   (pb_hooks/keller_transactions.pb.js). Danach dürfen Mitglieder nur ihre eigenen Buchungen löschen.
// - Neue Collection `keller_totp` für die Anmeldung mit Code (2FA). Ohne API-Regeln: Nur der Server
//   (pb_hooks/keller_twofactor.pb.js) und der Superuser im Dashboard kommen an die Geheimnisse.
// Rückgängig: `migrate down` entfernt beides wieder.

migrate(
  (db) => {
    const dao = new Dao(db);

    const transactions = dao.findCollectionByNameOrId("keller_transactions");
    if (!transactions.schema.getFieldByName("created_by")) {
      transactions.schema.addField(
        new SchemaField({ name: "created_by", type: "text", system: false, required: false, options: {} }),
      );
      dao.saveCollection(transactions);
    }

    try {
      dao.findCollectionByNameOrId("keller_totp");
      return; // gibt es schon
    } catch (_) {
      // anlegen
    }
    const totp = new Collection({
      name: "keller_totp",
      type: "base",
      system: false,
      schema: [
        { name: "user", type: "text", system: false, required: true, options: {} },
        { name: "secret", type: "text", system: false, required: false, options: {} },
        { name: "enabled", type: "bool", system: false, required: false, options: {} },
        { name: "lastStep", type: "number", system: false, required: false, options: {} },
        { name: "fails", type: "number", system: false, required: false, options: {} },
        { name: "lockedUntil", type: "number", system: false, required: false, options: {} },
      ],
      indexes: ["CREATE UNIQUE INDEX idx_keller_totp_user ON keller_totp (user)"],
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      options: {},
    });
    dao.saveCollection(totp);
  },
  (db) => {
    const dao = new Dao(db);
    try {
      dao.deleteCollection(dao.findCollectionByNameOrId("keller_totp"));
    } catch (_) {
      // gibt es nicht
    }
    const transactions = dao.findCollectionByNameOrId("keller_transactions");
    const field = transactions.schema.getFieldByName("created_by");
    if (field) {
      transactions.schema.removeField(field.id);
      dao.saveCollection(transactions);
    }
  },
);
