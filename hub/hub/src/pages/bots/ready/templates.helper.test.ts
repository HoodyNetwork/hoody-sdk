// @vitest-environment node
// The helper that makes ready-made Bots is a pinned copy of the SDK's (one helper for the SDK, the CLI and the Hub):
// templates.helper.ts is lib/bot-templates-core.ts byte for byte, and imports nothing. Skipped (reported) on a host
// without the SDK tree, or one whose SDK does not have the helper yet; HUB_BOT_TEMPLATES_SDK points the check at another
// SDK checkout, and then the helper must be there (a run that names an SDK never skips the check).
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { siblingPath } from '@core/test/monorepo';

const COPY = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'templates.helper.ts'), 'utf8');
const NAMED = process.env.HUB_BOT_TEMPLATES_SDK;
// The SDK tree by its name in the workspace layout (monorepo-layout.json), or HUB_BOT_TEMPLATES_SDK when a run names one.
const SDK = siblingPath(NAMED, 'sdk');
const SRC = SDK === null ? '' : join(SDK, 'lib', 'bot-templates-core.ts');

describe('the pinned helper for ready-made Bots', () => {
  it('stands alone: it imports nothing', () => {
    expect([...COPY.matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s+'([^']+)'/gms)].map((m) => m[1])).toEqual([]);
    expect(COPY).not.toMatch(/\bimport\(/);
  });
  it.runIf(NAMED !== undefined && NAMED !== '')('HUB_BOT_TEMPLATES_SDK holds lib/bot-templates-core.ts', () => {
    expect({ sdk: SDK, helper: existsSync(SRC) }).toEqual({ sdk: SDK, helper: true });
  });
  it.skipIf(!existsSync(SRC))('is the SDK’s, byte for byte', () => {
    expect(readFileSync(SRC, 'utf8') === COPY).toBe(true);
  });
});
