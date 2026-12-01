// What hub:check (scripts/check.ts) hands its vitest and tsc steps. Kept apart from check.ts, which runs on import, so
// the term tests can read the same values.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The environment of hub:check's vitest runs: the agent's own Vite cache folder, and the module cache off
 * (HUB_FS_CACHE=0), so the check before a land transforms every module fresh, whatever the caller's shell sets.
 */
export function checkVitestEnv(work: string, page?: string): Record<string, string> {
  return { HUB_CACHE_DIR: path.join(work, 'vite-test'), HUB_FS_CACHE: '0', ...(page ? { HUB_CHECK_PAGE: page } : {}) };
}

/**
 * hub:check's tsc build info for one agent and scope: hub/.cache/tsc/<agent>/tsc.<scope>.<digest>.tsbuildinfo, never
 * under node_modules. The digest covers the bytes of the tsconfig and of every file it extends by path (a package name
 * or a list in `extends` counts as written). tsc's incremental check misses some option changes: with two `paths`
 * targets swapped it keeps the old resolution and reports no error. So a changed tsconfig starts a cold check, and the
 * build info of the same scope under another digest is removed.
 */
export function tscBuildInfo(agent: string, scope: string, tsconfig: string, hub: string = HUB): string {
  const h = crypto.createHash('sha256');
  const seen = new Set<string>();
  for (let f: string | undefined = path.resolve(tsconfig); f !== undefined && !seen.has(f);) {
    seen.add(f);
    const text: string = fs.readFileSync(f, 'utf8');
    h.update(`${f}\n`).update(text).update('\n');
    const ext: string | undefined = /"extends"\s*:\s*"([^"]+)"/.exec(text)?.[1];
    f = ext !== undefined && /^\.{0,2}\//.test(ext) ? path.resolve(path.dirname(f), ext.endsWith('.json') ? ext : `${ext}.json`) : undefined;
  }
  const dir = path.join(hub, '.cache', 'tsc', agent);
  const name = `tsc.${scope}.${h.digest('hex').slice(0, 16)}.tsbuildinfo`;
  const mine = new RegExp(`^tsc\\.${scope.replace(/[^\w-]/g, '\\$&')}\\.[0-9a-f]{16}\\.tsbuildinfo$`);
  try {
    for (const n of fs.readdirSync(dir)) if (n !== name && mine.test(n)) fs.rmSync(path.join(dir, n), { force: true });
  } catch {
    // No folder yet.
  }
  return path.join(dir, name);
}
