// Legt auf dem alten PocketBase 0.22 Daten an, wie sie auf dem echten Server liegen: ein Mitglied mit
// eigenem Passwort, ein Artikel, eine Buchung und die gemeinsamen Einstellungen. Nach dem Update auf
// die neue Version prüft server.test.mjs, dass alles noch da ist und die Anmeldung geht.
const URL = process.env.PB_URL;

async function call(method, path, body, token) {
  const res = await fetch(URL + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok)
    throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(data)}`);
  return data;
}

const superToken = (
  await call("POST", "/api/admins/auth-with-password", {
    identity: "superuser@example.test",
    password: "test-superuser-123",
  })
).token;

await call(
  "POST",
  "/api/collections/users/records",
  {
    email: "alt@example.test",
    password: "alt-vorlaeufig",
    passwordConfirm: "alt-vorlaeufig",
    role: "mitglied",
    name: "Altes Mitglied",
    verified: true,
  },
  superToken,
);
await call("POST", "/api/keller/password", {
  identity: "alt@example.test",
  oldPassword: "alt-vorlaeufig",
  newPassword: "alt-eigenes-pw",
});
const member = await call("POST", "/api/collections/users/auth-with-password", {
  identity: "alt@example.test",
  password: "alt-eigenes-pw",
});

await call(
  "POST",
  "/api/collections/keller_items/records",
  {
    id: "altartikel00001",
    name: "Alter Artikel",
    quantity: 5,
    payload: { id: "altartikel00001", name: "Alter Artikel", quantity: 5 },
  },
  superToken,
);
await call(
  "POST",
  "/api/collections/keller_items/records",
  {
    id: "kellerconfig000",
    name: "__keller_config__",
    category: "__system__",
    quantity: 0,
    payload: { clubName: "Keller", categories: [], commonEvents: [] },
  },
  superToken,
);
await call(
  "POST",
  "/api/collections/keller_transactions/records",
  {
    id: "altebuchung0001",
    type: "withdraw",
    payload: { id: "altebuchung0001", type: "withdraw", items: [] },
  },
  member.token,
);
console.log("Testdaten auf PocketBase 0.22 angelegt");
