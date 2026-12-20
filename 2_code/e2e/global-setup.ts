import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PB_PORT, seed } from './seed';

/** Startet ein leeres Test-PocketBase mit den Regeln aus server/ und legt Testdaten an */
export default async function globalSetup() {
  const work = mkdtempSync(join(tmpdir(), 'keller-e2e-'));
  const script = resolve(import.meta.dirname, '../../server/test/start-pb.sh');
  execFileSync('bash', [script, work, String(PB_PORT)], { stdio: 'inherit' });
  const { superToken } = await seed();
  process.env.E2E_SUPER_TOKEN = superToken;

  return () => {
    try {
      process.kill(Number(readFileSync(join(work, 'pb.pid'), 'utf8')));
    } catch {
      // schon beendet
    }
    rmSync(work, { recursive: true, force: true });
  };
}
