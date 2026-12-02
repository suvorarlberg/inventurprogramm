/// <reference path="../pb_data/types.d.ts" />
// Wartungsmodus und Text für die Wiederverfügbarkeit, wie in SiP. Alle dürfen ihn lesen, auch ohne
// Anmeldung, weil die Wartungsseite vor der Anmeldung erscheint. Ändern geht nur über
// /api/keller/maintenance (Admin mit Passwort) oder als Superuser im Dashboard.
migrate(
  (app) => {
    const collection = new Collection({
      type: "base",
      name: "keller_maintenance",
      listRule: "",
      viewRule: "",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: "active", type: "bool" },
        { name: "message", type: "text", max: 200 },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    });
    app.save(collection);

    // Startet ausgeschaltet, damit die Installation niemanden aussperrt
    const record = new Record(collection);
    record.set("id", "kellerwartung00");
    record.set("active", false);
    record.set("message", "");
    app.save(record);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("keller_maintenance"));
  },
);
