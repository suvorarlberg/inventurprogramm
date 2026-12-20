/// <reference path="../pb_data/types.d.ts" />

// Für PocketBase 0.40 (Keller-Server). Wartungsmodus ein- oder ausschalten und den Text ändern, wie
// in SiP. Nur Konten aus `users` mit der Rolle „admin“, und jedes Mal mit dem eigenen Passwort.
routerAdd(
  "POST",
  "/api/keller/maintenance",
  (e) => {
    const auth = e.auth;
    if (!auth || auth.getString("role") !== "admin" || auth.getBool("isDisabled")) {
      return e.json(403, { code: 403, message: "Nur für Admins." });
    }
    const body = e.requestInfo().body || {};
    if (!auth.validatePassword(String(body.password || ""))) {
      return e.json(400, { code: 400, message: "Wartung", kellerMaintenance: "password" });
    }

    const record = $app.findRecordById("keller_maintenance", "kellerwartung00");
    if (typeof body.active === "boolean") record.set("active", body.active);
    if (typeof body.message === "string") {
      record.set("message", body.message.replace(/\s+/g, " ").trim().slice(0, 200));
    }
    $app.save(record);

    const saved = { active: record.getBool("active"), message: record.getString("message") };
    $app.logger().info("Wartungsmodus geändert", "by", auth.getString("email"), "active", saved.active);
    return e.json(200, saved);
  },
  $apis.requireAuth("users"),
);
