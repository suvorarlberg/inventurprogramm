/// <reference path="../pb_data/types.d.ts" />
// Für PocketBase 0.22 (Keller-Server). Wartungsmodus und Text für die Wiederverfügbarkeit, wie in SiP.
// Alle dürfen ihn lesen, auch ohne Anmeldung, weil die Wartungsseite vor der Anmeldung erscheint.
// Ändern geht nur über /api/keller/maintenance (Admin mit Passwort) oder als Admin im Dashboard.
migrate(
  (db) => {
    const dao = new Dao(db);
    const collection = new Collection({
      name: "keller_maintenance",
      type: "base",
      system: false,
      schema: [
        { name: "active", type: "bool", system: false, required: false, presentable: false, options: {} },
        {
          name: "message",
          type: "text",
          system: false,
          required: false,
          presentable: false,
          options: { min: null, max: 200, pattern: "" },
        },
      ],
      indexes: [],
      listRule: "",
      viewRule: "",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      options: {},
    });
    dao.saveCollection(collection);

    // Startet ausgeschaltet, damit die Installation niemanden aussperrt
    const record = new Record(collection, { id: "kellerwartung00", active: false, message: "" });
    dao.saveRecord(record);
  },
  (db) => {
    const dao = new Dao(db);
    dao.deleteCollection(dao.findCollectionByNameOrId("keller_maintenance"));
  },
);
