/// <reference path="../pb_data/types.d.ts" />
// Für PocketBase 0.22 (Keller-Server). Konten wie in SiP: Rollen „admin“ und „mitglied“ in `users`.
// - Admins legen Mitglieder an, setzen Passwörter, sperren und löschen sie. Admin-Konten ändert nur der
//   Superuser im Dashboard.
// - Artikel und Buchungen gibt es nur noch mit Anmeldung. Gesperrte Konten bekommen nichts.
// Rückgängig: `migrate down` setzt die alten, offenen Regeln wieder. Die neuen Felder bleiben dabei erhalten.

const SIGNED_IN = '@request.auth.collectionName = "users" && @request.auth.isDisabled = false';
const IS_ADMIN = SIGNED_IN + ' && @request.auth.role = "admin"';

const USER_RULES = {
  listRule: '@request.auth.id != "" && (id = @request.auth.id || @request.auth.role = "admin")',
  viewRule: '@request.auth.id != "" && (id = @request.auth.id || @request.auth.role = "admin")',
  createRule: IS_ADMIN + ' && @request.data.role = "mitglied"',
  updateRule:
    IS_ADMIN + ' && role != "admin" && (@request.data.role:isset = false || @request.data.role = "mitglied")',
  deleteRule: IS_ADMIN + ' && role != "admin"',
};
const MANAGE_RULE = IS_ADMIN + ' && role != "admin"';
const DATA_COLLECTIONS = ["keller_items", "keller_transactions"];

function addBoolField(collection, name) {
  if (collection.schema.getFieldByName(name)) return;
  collection.schema.addField(
    new SchemaField({ name: name, type: "bool", system: false, required: false, options: {} }),
  );
}

migrate(
  (db) => {
    const dao = new Dao(db);
    const users = dao.findCollectionByNameOrId("users");
    if (!users.schema.getFieldByName("role")) {
      users.schema.addField(
        new SchemaField({ name: "role", type: "text", system: false, required: false, options: {} }),
      );
    }
    addBoolField(users, "isDisabled");
    addBoolField(users, "mustChangePassword");
    for (const key in USER_RULES) users[key] = USER_RULES[key];
    const options = JSON.parse(JSON.stringify(users.options));
    options.manageRule = MANAGE_RULE;
    users.options = options;
    dao.saveCollection(users);

    for (const name of DATA_COLLECTIONS) {
      const collection = dao.findCollectionByNameOrId(name);
      collection.listRule = SIGNED_IN;
      collection.viewRule = SIGNED_IN;
      collection.createRule = SIGNED_IN;
      collection.updateRule = SIGNED_IN;
      collection.deleteRule = SIGNED_IN;
      dao.saveCollection(collection);
    }
  },
  (db) => {
    const dao = new Dao(db);
    for (const name of DATA_COLLECTIONS) {
      const collection = dao.findCollectionByNameOrId(name);
      collection.listRule = "";
      collection.viewRule = "";
      collection.createRule = "";
      collection.updateRule = "";
      collection.deleteRule = "";
      dao.saveCollection(collection);
    }
    const users = dao.findCollectionByNameOrId("users");
    users.listRule = "id = @request.auth.id";
    users.viewRule = "id = @request.auth.id";
    users.createRule = "@request.data.role:isset = false";
    users.updateRule = "id = @request.auth.id && @request.data.role:isset = false";
    users.deleteRule = "id = @request.auth.id";
    const options = JSON.parse(JSON.stringify(users.options));
    options.manageRule = null;
    users.options = options;
    dao.saveCollection(users);
  },
);
