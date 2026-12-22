/**
 * Testdaten für die Oberflächen-Tests: Konten und Artikel auf dem Test-PocketBase
 * (server/test/start-pb.sh). Läuft gegen einen leeren Server.
 */
export const PB_PORT = Number(process.env.PB_TEST_PORT ?? 8097);
export const PB_URL = `http://127.0.0.1:${PB_PORT}`;

export const ADMIN = { email: 'admin@example.test', password: 'admin-passwort-1' };
export const MEMBER = { email: 'anna.beispiel@example.test', password: 'anna-eigenes-pw' };

async function call(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(PB_URL + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(data)}`);
  return data;
}

export function item(id: string, name: string, quantity: number, isReturnable = false) {
  return {
    id,
    name,
    category: isReturnable ? 'equipment' : 'drinks_food',
    unit: 'Stück',
    allowFractions: false,
    isReturnable,
    quantity,
    minStock: 0,
    aliases: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

export async function seed() {
  // PocketBase 0.40: Superuser in _superusers, PocketBase 0.22: /api/admins
  const superPath =
    process.env.PB_MODE === 'legacy'
      ? '/api/admins/auth-with-password'
      : '/api/collections/_superusers/auth-with-password';
  const superToken = (
    await call('POST', superPath, {
      identity: 'superuser@example.test',
      password: 'test-superuser-123',
    })
  ).token;
  // Alle Tests melden sich von derselben Adresse an, die Bremse prüft server/test/server.test.mjs
  if (process.env.PB_MODE !== 'legacy') {
    await call('PATCH', '/api/settings', { rateLimits: { enabled: false } }, superToken);
  }
  const user = (email: string, password: string, role: string, name: string) =>
    call(
      'POST',
      '/api/collections/users/records',
      { email, password, passwordConfirm: password, role, name, verified: true },
      superToken,
    );
  await user(ADMIN.email, ADMIN.password, 'admin', 'Erika Admin');
  await user(MEMBER.email, 'vorlaeufig-123', 'mitglied', 'Anna Beispiel');
  await call('POST', '/api/keller/password', {
    identity: MEMBER.email,
    oldPassword: 'vorlaeufig-123',
    newPassword: MEMBER.password,
  });

  for (const it of [
    item('colaflasche0001', 'Cola', 20),
    item('kabeltrommel001', 'Kabeltrommel', 3, true),
    item('sandwichtoast01', 'Sandwichtoaster', 1, true),
    item('beamer000000001', 'Beamer', 1, true),
  ]) {
    await call(
      'POST',
      '/api/collections/keller_items/records',
      {
        id: it.id,
        name: it.name,
        category: it.category,
        quantity: it.quantity,
        updated_at: it.updatedAt,
        payload: it,
      },
      superToken,
    );
  }
  return { superToken };
}

/** Liest Datensätze direkt vom Server, um zu prüfen, was angekommen ist */
export async function serverRecords(collection: string, superToken: string) {
  return (
    await call('GET', `/api/collections/${collection}/records?perPage=500`, undefined, superToken)
  ).items as Record<string, unknown>[];
}
