/// <reference path="../pb_data/types.d.ts" />
// Nur für den Test (server/test/run.sh): legt die Collections an, die auf dem echten Server schon von
// Hand angelegt wurden, bevor es Migrationen gab. Nicht auf den Server kopieren.
migrate((db) => {
  const dao = new Dao(db);
  const text = (name) => ({
    name: name,
    type: "text",
    system: false,
    required: false,
    options: {},
  });
  const json = (name) => ({
    name: name,
    type: "json",
    system: false,
    required: false,
    options: { maxSize: 2000000 },
  });
  dao.saveCollection(
    new Collection({
      name: "keller_items",
      type: "base",
      schema: [
        text("name"),
        text("category"),
        {
          name: "quantity",
          type: "number",
          system: false,
          required: false,
          options: {},
        },
        text("updated_at"),
        json("payload"),
      ],
      listRule: "",
      viewRule: "",
      createRule: "",
      updateRule: "",
      deleteRule: "",
    }),
  );
  dao.saveCollection(
    new Collection({
      name: "keller_transactions",
      type: "base",
      schema: [text("timestamp"), text("type"), json("payload")],
      listRule: "",
      viewRule: "",
      createRule: "",
      updateRule: "",
      deleteRule: "",
    }),
  );
  const users = dao.findCollectionByNameOrId("users");
  users.schema.addField(
    new SchemaField({
      name: "role",
      type: "text",
      system: false,
      required: false,
      options: {},
    }),
  );
  dao.saveCollection(users);
});
