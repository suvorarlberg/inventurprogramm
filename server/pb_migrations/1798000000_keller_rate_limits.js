/// <reference path="../pb_data/types.d.ts" />
// Für PocketBase 0.40 (Keller-Server), läuft nicht mit 0.22. Bremst das Durchprobieren von Passwörtern:
// Von einer Internetadresse gehen höchstens 10 Anmeldungen und 10 Aufrufe von /api/keller/… (Passwort
// ändern, Wartung, 2FA) in 5 Minuten. Danach antwortet der Server mit 429, die App bittet dann zu warten.
// Mit 2FA zählt eine Anmeldung doppelt (erst Passwort, dann Code).
// Alles andere (Abgleich, Buchungen) bleibt ohne Grenze, damit nach langem Offline-Sein alles hochgeht.
// PocketBase läuft hinter Caddy. Damit nicht alle Handys als eine Adresse zählen, nimmt es die Adresse
// aus X-Forwarded-For, die Caddy setzt.
// Schon eingestellte Grenzen und Proxy-Header bleiben. Rückgängig: `migrate down` schaltet die Bremse aus.

migrate(
  (app) => {
    const settings = app.settings();
    const own = [
      { label: "*:authWithPassword", audience: "", duration: 300, maxRequests: 10 },
      { label: "POST /api/keller/", audience: "", duration: 300, maxRequests: 10 },
    ];
    // Ausgeschaltet stehen dort nur die Vorgaben von PocketBase. Die wären für den Abgleich zu streng.
    const kept = settings.rateLimits.enabled
      ? JSON.parse(JSON.stringify(settings.rateLimits.rules)).filter(
          (rule) => !own.some((o) => o.label === rule.label),
        )
      : [];
    settings.rateLimits.rules = own.concat(kept);
    settings.rateLimits.enabled = true;
    if (settings.trustedProxy.headers.length === 0) settings.trustedProxy.headers = ["X-Forwarded-For"];
    app.save(settings);
  },
  (app) => {
    const settings = app.settings();
    settings.rateLimits.enabled = false;
    app.save(settings);
  },
);
