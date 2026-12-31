// Prüft die Server-Regeln aus server/pb_migrations und server/pb_hooks gegen ein echtes PocketBase.
// Wird von run.sh gestartet, das den Server vorher aufsetzt.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startMailbox } from "./mailbox.mjs";

const require = createRequire(import.meta.url);
const totp = require("../pb_hooks/keller_totp.js");

const URL = process.env.PB_URL;
let superToken = "";

// Jeder Aufruf kommt von einer eigenen Adresse, damit die Bremse nur in ihrem eigenen Test greift
let callCount = 0;

async function call(method, path, { token, body, headers = {} } = {}) {
  const res = await fetch(URL + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": `198.18.${callCount >> 8}.${callCount++ & 255}`,
      ...(token ? { Authorization: token } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

/** Grund aus der Antwort, oben oder in data (PocketBase 0.22) */
/**
 * Ob die Antwort einen Grund trägt. PocketBase 0.22 legt ihn als Schlüssel in `data` ab (den Wert ersetzt
 * es durch eine Fehlerbeschreibung). Die App prüft deshalb auch nur, ob der Schlüssel da ist.
 */
const hasReason = (res, key) =>
  res.data?.[key] !== undefined || res.data?.data?.[key] !== undefined;

async function createUser(email, password, role) {
  const res = await call("POST", "/api/collections/users/records", {
    token: superToken,
    body: {
      email,
      password,
      passwordConfirm: password,
      role,
      name: email,
      verified: true,
    },
  });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  return res.data;
}

const login = (email, password, code) =>
  call("POST", "/api/collections/users/auth-with-password", {
    body: { identity: email, password },
    headers: code ? { "X-SiP-2FA": code } : {},
  });

const accounts = {};

before(async () => {
  const res = await call("POST", process.env.SUPER_AUTH_PATH, {
    body: {
      identity: process.env.SUPER_EMAIL,
      password: process.env.SUPER_PASSWORD,
    },
  });
  assert.equal(
    res.status,
    200,
    `${process.env.SUPER_AUTH_PATH}: ${JSON.stringify(res.data)}`,
  );
  superToken = res.data.token;

  await createUser("admin@example.test", "admin-passwort-1", "admin");
  await createUser("anna@example.test", "vorlaeufig-1", "mitglied");
  await createUser("ben@example.test", "vorlaeufig-2", "mitglied");

  // Mitglieder setzen ihr eigenes Passwort, erst dann geht die Anmeldung
  for (const [name, old] of [
    ["anna", "vorlaeufig-1"],
    ["ben", "vorlaeufig-2"],
  ]) {
    const changed = await call("POST", "/api/keller/password", {
      body: {
        identity: `${name}@example.test`,
        oldPassword: old,
        newPassword: `${name}-eigenes-pw`,
      },
    });
    assert.equal(changed.status, 200, JSON.stringify(changed.data));
  }
  for (const [name, pw] of [
    ["admin", "admin-passwort-1"],
    ["anna", "anna-eigenes-pw"],
    ["ben", "ben-eigenes-pw"],
  ]) {
    const res = await login(`${name}@example.test`, pw);
    assert.equal(res.status, 200, JSON.stringify(res.data));
    accounts[name] = { token: res.data.token, id: res.data.record.id };
  }
});

test("ein neues Mitglied muss zuerst sein vorläufiges Passwort ändern", async () => {
  await createUser("neu@example.test", "vorlaeufig-3", "mitglied");
  const res = await login("neu@example.test", "vorlaeufig-3");
  assert.equal(res.status, 400);
  assert.ok(hasReason(res, "kellerPassword"), JSON.stringify(res.data));
});

test(
  "eine Anmeldung gilt fast 3 Jahre, auch nach dem Verlängern, und endet beim Sperren",
  { skip: process.env.PB_MODE === "legacy" },
  async () => {
    const daysLeft = (token) => {
      const { exp } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
      return (exp - Date.now() / 1000) / 86400;
    };
    const refresh = (token) =>
      call("POST", "/api/collections/users/auth-refresh", { token });
    assert.ok(daysLeft(accounts.anna.token) > 1000, String(daysLeft(accounts.anna.token)));
    const refreshed = await refresh(accounts.anna.token);
    assert.equal(refreshed.status, 200);
    assert.ok(daysLeft(refreshed.data.token) > 1000);

    await createUser("dauer@example.test", "admin-passwort-9", "admin");
    const signedIn = await login("dauer@example.test", "admin-passwort-9");
    assert.equal(signedIn.status, 200, JSON.stringify(signedIn.data));
    await call("PATCH", `/api/collections/users/records/${signedIn.data.record.id}`, {
      token: superToken,
      body: { isDisabled: true },
    });
    assert.equal((await refresh(signedIn.data.token)).status, 403);
  },
);

test("ohne Anmeldung gibt der Server keine Artikel und Buchungen heraus", async () => {
  await call("POST", "/api/collections/keller_items/records", {
    token: accounts.admin.token,
    body: {
      id: "sichtbar0000000",
      name: "Bier",
      quantity: 1,
      payload: { id: "sichtbar0000000" },
    },
  });
  for (const name of ["keller_items", "keller_transactions"]) {
    const res = await call("GET", `/api/collections/${name}/records`);
    assert.equal(res.data.totalItems ?? res.data.items?.length ?? 0, 0, name);
  }
});

test("nur Admins legen Artikel an und löschen sie", async () => {
  const item = {
    id: "artikel00000001",
    name: "Cola",
    quantity: 10,
    payload: { id: "cola", name: "Cola", quantity: 10 },
  };
  const asMember = await call("POST", "/api/collections/keller_items/records", {
    token: accounts.anna.token,
    body: item,
  });
  assert.equal(asMember.status, 403);
  const asAdmin = await call("POST", "/api/collections/keller_items/records", {
    token: accounts.admin.token,
    body: item,
  });
  assert.equal(asAdmin.status, 200);
  const del = await call(
    "DELETE",
    "/api/collections/keller_items/records/artikel00000001",
    { token: accounts.anna.token },
  );
  assert.equal(del.status, 403);
});

test("Mitglieder ändern am Artikel nur den Bestand und Ähnliches", async () => {
  const path = "/api/collections/keller_items/records/artikel00000001";
  const stock = await call("PATCH", path, {
    token: accounts.anna.token,
    body: { quantity: 8, payload: { id: "cola", name: "Cola", quantity: 8 } },
  });
  assert.equal(stock.status, 200, JSON.stringify(stock.data));
  const rename = await call("PATCH", path, {
    token: accounts.anna.token,
    body: { payload: { id: "cola", name: "Pepsi", quantity: 8 } },
  });
  assert.equal(rename.status, 403);
});

test("der Server merkt sich, wer eine Buchung angelegt hat, und Mitglieder löschen nur eigene", async () => {
  const create = (who, id) =>
    call("POST", "/api/collections/keller_transactions/records", {
      token: accounts[who].token,
      body: {
        id,
        type: "withdraw",
        payload: { id, type: "withdraw", items: [] },
        created_by: "gefaelscht",
      },
    });
  assert.equal(
    (await create("anna", "buchunganna0001")).data.created_by,
    accounts.anna.id,
  );
  assert.equal(
    (await create("ben", "buchungben00001")).data.created_by,
    accounts.ben.id,
  );

  const foreign = await call(
    "DELETE",
    "/api/collections/keller_transactions/records/buchungben00001",
    {
      token: accounts.anna.token,
    },
  );
  assert.equal(foreign.status, 403);
  const own = await call(
    "DELETE",
    "/api/collections/keller_transactions/records/buchunganna0001",
    {
      token: accounts.anna.token,
    },
  );
  assert.equal(own.status, 204);
});

test("Mitglieder können keine Admins anlegen und sich nicht selbst zum Admin machen", async () => {
  const create = await call("POST", "/api/collections/users/records", {
    token: accounts.anna.token,
    body: {
      email: "boese@example.test",
      password: "xxxxxxxxxx",
      passwordConfirm: "xxxxxxxxxx",
      role: "admin",
    },
  });
  assert.notEqual(create.status, 200);
  const promote = await call(
    "PATCH",
    `/api/collections/users/records/${accounts.anna.id}`,
    {
      token: accounts.anna.token,
      body: { role: "admin" },
    },
  );
  assert.notEqual(promote.status, 200);
});

test("gesperrte Konten können sich nicht anmelden", async () => {
  const user = await createUser(
    "gesperrt@example.test",
    "vorlaeufig-4",
    "mitglied",
  );
  await call("POST", "/api/keller/password", {
    body: {
      identity: "gesperrt@example.test",
      oldPassword: "vorlaeufig-4",
      newPassword: "gesperrt-eigenes",
    },
  });
  await call("PATCH", `/api/collections/users/records/${user.id}`, {
    token: accounts.admin.token,
    body: { isDisabled: true },
  });
  const res = await login("gesperrt@example.test", "gesperrt-eigenes");
  assert.equal(res.status, 403);
  assert.ok(hasReason(res, "kellerDisabled"), JSON.stringify(res.data));
});

test("Admins mit 2FA brauchen beim Anmelden einen Code, der nur einmal gilt", async () => {
  const setup = await call("POST", "/api/keller/2fa/setup", {
    token: accounts.admin.token,
  });
  assert.equal(setup.status, 200, JSON.stringify(setup.data));
  const step = Math.floor(Date.now() / 1000 / totp.PERIOD);
  const enable = await call("POST", "/api/keller/2fa/enable", {
    token: accounts.admin.token,
    body: { code: totp.codeForStep(setup.data.secret, step - 1) },
  });
  assert.equal(enable.status, 200, JSON.stringify(enable.data));

  const withoutCode = await login("admin@example.test", "admin-passwort-1");
  assert.ok(
    hasReason(withoutCode, "kellerCodeRequired"),
    JSON.stringify(withoutCode.data),
  );
  const wrong = await login("admin@example.test", "admin-passwort-1", "000000");
  assert.ok(hasReason(wrong, "kellerCodeInvalid"), JSON.stringify(wrong.data));

  const code = totp.codeForStep(setup.data.secret, step);
  assert.equal(
    (await login("admin@example.test", "admin-passwort-1", code)).status,
    200,
  );
  const again = await login("admin@example.test", "admin-passwort-1", code);
  assert.ok(hasReason(again, "kellerCodeInvalid"), JSON.stringify(again.data));

  const members = await call("POST", "/api/keller/2fa/setup", {
    token: accounts.anna.token,
  });
  assert.equal(members.status, 403);
});

test(
  "mit einem Konto verschwindet auch sein 2FA-Geheimnis, andere bleiben",
  { skip: process.env.PB_MODE === "legacy" },
  async () => {
    const setUp = async (email) => {
      const user = await createUser(email, "admin-passwort-1", "admin");
      const { data } = await login(email, "admin-passwort-1");
      const res = await call("POST", "/api/keller/2fa/setup", {
        token: data.token,
      });
      assert.equal(res.status, 200, JSON.stringify(res.data));
      return user.id;
    };
    const secretsOf = async (id) => {
      const res = await call(
        "GET",
        `/api/collections/keller_totp/records?filter=${encodeURIComponent(`user="${id}"`)}`,
        { token: superToken },
      );
      assert.equal(res.status, 200, JSON.stringify(res.data));
      return res.data.items.length;
    };
    const gone = await setUp("weg@example.test");
    const stays = await setUp("bleibt@example.test");
    assert.equal(await secretsOf(gone), 1);

    const deleted = await call(
      "DELETE",
      `/api/collections/users/records/${gone}`,
      { token: superToken },
    );
    assert.equal(deleted.status, 204);
    assert.equal(await secretsOf(gone), 0);
    assert.equal(await secretsOf(stays), 1);
  },
);

test("die App kann nur geänderte Buchungen abholen (Filter auf updated)", async () => {
  const list = (filter) =>
    call(
      "GET",
      `/api/collections/keller_transactions/records?perPage=500${filter ? `&filter=${encodeURIComponent(filter)}` : ""}`,
      {
        token: accounts.ben.token,
      },
    );
  const all = await list();
  assert.equal(all.status, 200);
  const newest = all.data.items
    .map((r) => r.updated)
    .sort()
    .at(-1);
  await call("POST", "/api/collections/keller_transactions/records", {
    token: accounts.ben.token,
    body: {
      id: "buchungben00002",
      type: "withdraw",
      payload: { id: "buchungben00002", items: [] },
    },
  });
  const changed = await list(`updated >= "${newest}"`);
  assert.equal(changed.status, 200);
  assert.ok(changed.data.items.some((r) => r.id === "buchungben00002"));
  assert.ok(changed.data.items.every((r) => r.updated >= newest));
});

test(
  "nach dem Update sind Konten, Artikel und Buchungen von vorher noch da",
  { skip: process.env.PB_MODE === "legacy" },
  async () => {
    const res = await login("alt@example.test", "alt-eigenes-pw");
    assert.equal(res.status, 200, JSON.stringify(res.data));
    const token = res.data.token;
    const items = await call(
      "GET",
      "/api/collections/keller_items/records?perPage=500",
      { token },
    );
    assert.ok(items.data.items.some((i) => i.name === "Alter Artikel"));
    assert.ok(items.data.items.some((i) => i.id === "kellerconfig000"));
    const txs = await call(
      "GET",
      "/api/collections/keller_transactions/records?perPage=500",
      { token },
    );
    const old = txs.data.items.find((t) => t.id === "altebuchung0001");
    assert.ok(old, "alte Buchung fehlt");
    assert.equal(old.created_by, res.data.record.id);
    assert.ok(
      old.updated,
      "Feld updated fehlt (braucht die App für den Abgleich)",
    );
    // Die eigene alte Buchung darf das Mitglied weiterhin löschen
    const del = await call(
      "DELETE",
      "/api/collections/keller_transactions/records/altebuchung0001",
      { token },
    );
    assert.equal(del.status, 204);
  },
);

test("Admins legen Mitglieder an, aber keine Admins", async () => {
  const body = (email, role) => ({
    email,
    password: "vorlaeufig-99",
    passwordConfirm: "vorlaeufig-99",
    role,
    name: email,
  });
  const member = await call("POST", "/api/collections/users/records", {
    token: accounts.admin.token,
    body: body("vom-admin@example.test", "mitglied"),
  });
  assert.equal(member.status, 200, JSON.stringify(member.data));
  assert.equal(member.data.mustChangePassword, true);
  const admin = await call("POST", "/api/collections/users/records", {
    token: accounts.admin.token,
    body: body("zweiter-admin@example.test", "admin"),
  });
  assert.notEqual(admin.status, 200);
});

test("Admins schalten den Wartungsmodus mit ihrem Passwort", async () => {
  const path = "/api/keller/maintenance";
  const member = await call("POST", path, {
    token: accounts.anna.token,
    body: { password: "anna-eigenes-pw", active: true },
  });
  assert.equal(member.status, 403);
  const wrong = await call("POST", path, {
    token: accounts.ben.token,
    body: { password: "falsch", active: true },
  });
  assert.equal(wrong.status, 403);
  // Admin-Token nach 2FA neu holen ist nicht nötig, das alte gilt weiter
  const on = await call("POST", path, {
    token: accounts.admin.token,
    body: { password: "admin-passwort-1", active: true, message: "Test" },
  });
  assert.equal(on.status, 200, JSON.stringify(on.data));
  const state = await call(
    "GET",
    "/api/collections/keller_maintenance/records/kellerwartung00",
  );
  assert.equal(state.data.active, true);
  await call("POST", path, {
    token: accounts.admin.token,
    body: { password: "admin-passwort-1", active: false },
  });
});

test("Mitglieder können keinen Artikel als Einstellungen ausgeben", async () => {
  const path = "/api/collections/keller_items/records";
  const rename = await call("PATCH", `${path}/sichtbar0000000`, {
    token: accounts.anna.token,
    body: { name: "__keller_config__", category: "__system__", quantity: 3 },
  });
  assert.equal(rename.status, 200, JSON.stringify(rename.data));
  assert.equal(rename.data.name, "Bier");
  assert.equal(rename.data.category, "");
  assert.equal(rename.data.quantity, 3);

  // Auch nicht mit dem Recht „Neue Artikel anlegen“
  const config = await call("GET", `${path}/kellerconfig000`, { token: superToken });
  const exists = config.status === 200;
  const payload = {
    ...(exists ? config.data.payload : {}),
    memberOverrides: { [accounts.anna.id]: { canCreateItems: true } },
  };
  const saved = await call(exists ? "PATCH" : "POST", exists ? `${path}/kellerconfig000` : path, {
    token: superToken,
    body: { id: "kellerconfig000", name: "__keller_config__", category: "__system__", payload },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  const create = (id, name, category) =>
    call("POST", path, {
      token: accounts.anna.token,
      body: { id, name, category, quantity: 1, payload: { id, name } },
    });
  assert.equal((await create("falsch000000001", "__keller_config__", "")).status, 403);
  assert.equal((await create("falsch000000002", "Harmlos", "__system__")).status, 403);
  assert.equal((await create("erlaubt00000001", "Limo", "drinks_food")).status, 200);
});

test("Mitglieder ändern Art und Zeitpunkt einer Buchung nicht, Rückgaben gehen weiter", async () => {
  const path = "/api/collections/keller_transactions/records";
  const payload = {
    id: "leihe0000000001",
    type: "withdraw",
    status: "open",
    items: [{ itemId: "x", quantityChange: -2 }],
  };
  const created = await call("POST", path, {
    token: accounts.ben.token,
    body: { id: payload.id, type: "withdraw", timestamp: "2026-12-01T10:00:00Z", payload },
  });
  assert.equal(created.status, 200, JSON.stringify(created.data));
  const res = await call("PATCH", `${path}/${payload.id}`, {
    token: accounts.anna.token,
    body: {
      type: "restock",
      timestamp: "1999-01-01T00:00:00Z",
      payload: { ...payload, status: "returned", items: [{ ...payload.items[0], returnedQuantity: 2 }] },
    },
  });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.equal(res.data.type, "withdraw");
  assert.equal(res.data.timestamp, "2026-12-01T10:00:00Z");
  assert.equal(res.data.payload.status, "returned");
});

test(
  "Passwörter lassen sich nicht beliebig oft durchprobieren",
  { skip: process.env.PB_MODE === "legacy" },
  async () => {
    const attempts = async (path, body, ip) => {
      const results = [];
      for (let i = 0; i < 11; i++) {
        results.push((await call("POST", path, { body, headers: { "X-Forwarded-For": ip } })).status);
      }
      return results;
    };
    const loginPath = "/api/collections/users/auth-with-password";
    const wrong = { identity: "ben@example.test", password: "falsch" };
    const logins = await attempts(loginPath, wrong, "203.0.113.7");
    assert.deepEqual([...new Set(logins.slice(0, 10))], [400]);
    assert.equal(logins[10], 429);

    const changes = await attempts(
      "/api/keller/password",
      { identity: "ben@example.test", oldPassword: "falsch", newPassword: "egal-egal-1" },
      "203.0.113.7",
    );
    assert.deepEqual([...new Set(changes.slice(0, 10))], [400]);
    assert.equal(changes[10], 429);

    // Andere Adressen sind nicht betroffen, der Abgleich derselben Adresse auch nicht
    const other = await call("POST", loginPath, {
      body: { identity: "ben@example.test", password: "ben-eigenes-pw" },
      headers: { "X-Forwarded-For": "203.0.113.8" },
    });
    assert.equal(other.status, 200, JSON.stringify(other.data));
    const syncs = await Promise.all(
      Array.from({ length: 100 }, () =>
        call("GET", "/api/collections/keller_items/records", {
          token: accounts.ben.token,
          headers: { "X-Forwarded-For": "203.0.113.7" },
        }),
      ),
    );
    assert.ok(syncs.every((r) => r.status === 200));
  },
);

test(
  "Einladung und „Passwort vergessen“ gehen nur an bestätigte Adressen von Mitgliedern",
  { skip: process.env.PB_MODE === "legacy" },
  async () => {
    const box = await startMailbox();
    try {
      const mailEnabled = async () => (await call("GET", "/api/keller/mail")).data.enabled;
      const invite = (ids, token = accounts.admin.token) =>
        call("POST", "/api/keller/invite", { token, body: { ids } });
      const forgot = (email) =>
        call("POST", "/api/collections/users/request-password-reset", { body: { email } });
      const confirm = (token, password) =>
        call("POST", "/api/collections/users/confirm-password-reset", {
          body: { token, password, passwordConfirm: password },
        });
      const tokenOf = (mail) => mail.text.match(/#passwort=([\w.-]+)/)[1];

      const member = await createUser("mia@example.test", "vorlaeufig-7", "mitglied");
      assert.equal(await mailEnabled(), false);
      assert.equal((await invite([member.id])).status, 400);
      const smtp = await call("PATCH", "/api/settings", {
        token: superToken,
        body: { smtp: { enabled: true, host: "127.0.0.1", port: box.port, tls: false } },
      });
      assert.equal(smtp.status, 200, JSON.stringify(smtp.data));
      assert.equal(await mailEnabled(), true);

      // Unbestätigte Adresse und Admin: gleiche Antwort wie immer, aber keine E-Mail
      assert.equal((await invite([member.id])).data.results[0].reason, "no_address");
      await call("PATCH", `/api/collections/users/records/${accounts.admin.id}`, {
        token: superToken,
        body: { realEmail: true },
      });
      assert.equal((await invite([accounts.admin.id])).data.results[0].reason, "admin");
      for (const email of ["mia@example.test", "admin@example.test", "niemand@example.test"]) {
        assert.equal((await forgot(email)).status, 204, email);
      }
      await call("POST", "/api/collections/users/request-verification", {
        body: { email: "mia@example.test" },
      });
      await new Promise((resolve) => setTimeout(resolve, 500));
      assert.equal(box.mails.length, 0, JSON.stringify(box.mails));

      // Nur Admins bestätigen Adressen und laden ein
      const path = `/api/collections/users/records/${member.id}`;
      const own = await call("PATCH", `/api/collections/users/records/${accounts.anna.id}`, {
        token: accounts.anna.token,
        body: { realEmail: true },
      });
      assert.notEqual(own.status, 200);
      assert.equal((await invite([member.id], accounts.anna.token)).status, 403);
      const changed = await call("PATCH", path, {
        token: accounts.admin.token,
        body: { email: "mia.neu@example.test", realEmail: true },
      });
      assert.equal(changed.status, 200, JSON.stringify(changed.data));

      // Einladung: Link setzt ein eigenes Passwort, danach geht die Anmeldung
      const sent = await invite([member.id, "gibtesnicht0000"]);
      assert.deepEqual(sent.data.results, [
        { id: member.id, sent: true },
        { id: "gibtesnicht0000", sent: false, reason: "missing" },
      ]);
      const invitation = await box.next();
      assert.deepEqual(invitation.to, ["mia.neu@example.test"]);
      assert.match(invitation.text, /dein persönliches Passwort fest/);
      const token = tokenOf(invitation);
      const { exp } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
      assert.ok(Math.abs((exp - Date.now() / 1000) / 86400 - 7) < 0.1);
      const short = await confirm(token, "zu-kurz-1");
      assert.equal(short.status, 400);
      assert.ok(hasReason(short, "kellerPassword"), JSON.stringify(short.data));
      const set = await confirm(token, "mia-eigenes-pw");
      assert.equal(set.status, 204, JSON.stringify(set.data));
      assert.equal((await login("mia.neu@example.test", "mia-eigenes-pw")).status, 200);
      assert.equal((await invite([member.id])).data.results[0].reason, "has_password");
      // Der Link gilt nur einmal
      assert.equal((await confirm(token, "noch-ein-passwort")).status, 400);

      // Passwort vergessen
      assert.equal((await forgot("mia.neu@example.test")).status, 204);
      const reset = await box.next();
      assert.match(reset.text, /Der Link ist 30 Minuten gültig/);

      // Ein gesperrtes Konto kommt auch mit einem gültigen Link nicht hinein
      const disable = (isDisabled) =>
        call("PATCH", path, { token: accounts.admin.token, body: { isDisabled } });
      await disable(true);
      assert.equal((await confirm(tokenOf(reset), "mia-zweites-pw")).status, 403);
      assert.equal((await invite([member.id])).data.results[0].reason, "disabled");
      await disable(false);
      assert.equal((await confirm(tokenOf(reset), "mia-zweites-pw")).status, 204);
      assert.equal((await login("mia.neu@example.test", "mia-zweites-pw")).status, 200);

      // Niemand kann ein Postfach mit Anforderungen fluten
      const statuses = [];
      for (let i = 0; i < 6; i++) {
        const res = await call("POST", "/api/collections/users/request-password-reset", {
          body: { email: "niemand@example.test" },
          headers: { "X-Forwarded-For": "203.0.113.50" },
        });
        statuses.push(res.status);
      }
      assert.deepEqual(statuses, [204, 204, 204, 204, 204, 429]);
    } finally {
      await call("PATCH", "/api/settings", {
        token: superToken,
        body: { smtp: { enabled: false } },
      });
      box.close();
    }
  },
);
