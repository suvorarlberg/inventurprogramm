/// <reference path="../pb_data/types.d.ts" />

// Für PocketBase 0.22 (Keller-Server). Wartungsmodus ein- oder ausschalten und den Text ändern, wie
// in SiP. Nur Konten aus `users` mit der Rolle „admin“, und jedes Mal mit dem eigenen Passwort.
routerAdd("POST", "/api/keller/maintenance", (c) => {
  const info = $apis.requestInfo(c);
  const auth = info.authRecord;
  if (!auth || auth.getString("role") !== "admin" || auth.getBool("isDisabled")) {
    return c.json(403, { code: 403, message: "Nur für Admins." });
  }
  const body = info.data || {};
  if (!auth.validatePassword(String(body.password || ""))) {
    return c.json(400, { code: 400, message: "Wartung", kellerMaintenance: "password" });
  }

  const dao = $app.dao();
  const record = dao.findRecordById("keller_maintenance", "kellerwartung00");
  if (typeof body.active === "boolean") record.set("active", body.active);
  if (typeof body.message === "string") {
    record.set("message", body.message.replace(/\s+/g, " ").trim().slice(0, 200));
  }
  dao.saveRecord(record);

  const saved = { active: record.getBool("active"), message: record.getString("message") };
  $app.logger().info("Wartungsmodus geändert", "by", auth.getString("email"), "active", saved.active);
  return c.json(200, saved);
}, $apis.requireRecordAuth("users"));
