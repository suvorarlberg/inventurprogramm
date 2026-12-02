/// <reference path="../pb_data/types.d.ts" />

// Wartungsmodus ein- oder ausschalten und den Text ändern, wie in SiP. Nur Konten aus `users` mit der
// Rolle „admin“, und jedes Mal mit dem eigenen Passwort.
routerAdd("POST", "/api/keller/maintenance", (e) => {
  if (e.auth.getString("role") !== "admin" || e.auth.getBool("isDisabled")) {
    return e.json(403, { status: 403, message: "Nur für Admins." });
  }
  const body = e.requestInfo().body;
  if (!e.auth.validatePassword(String(body.password || ""))) {
    return e.json(400, { status: 400, message: "Wartung", kellerMaintenance: "password" });
  }

  const record = e.app.findRecordById("keller_maintenance", "kellerwartung00");
  if (typeof body.active === "boolean") record.set("active", body.active);
  if (typeof body.message === "string") {
    record.set("message", body.message.replace(/\s+/g, " ").trim().slice(0, 200));
  }
  e.app.save(record);

  const saved = { active: record.getBool("active"), message: record.getString("message") };
  e.app.logger().info("Wartungsmodus geändert", "by", e.auth.getString("name"), "active", saved.active);
  return e.json(200, saved);
}, $apis.requireAuth("users"), $apis.bodyLimit(4096));
