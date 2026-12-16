// @vitest-environment node
// The module cache is opt-in (vite.config.mts): only HUB_FS_CACHE=1 turns it on; unset or any other value leaves every
// module transformed fresh. Read through Vite, as devcss.test.ts does, so the config is evaluated anew for each value.
import { fileURLToPath } from 'node:url';
import { resolveConfig } from 'vite';
import { afterEach, expect, test } from 'vitest';

const configFile = fileURLToPath(new URL('../../vite.config.mts', import.meta.url));
const saved = process.env.HUB_FS_CACHE;
afterEach(() => {
  if (saved === undefined) delete process.env.HUB_FS_CACHE;
  else process.env.HUB_FS_CACHE = saved;
});

const fsModuleCache = async (value: string | undefined): Promise<unknown> => {
  if (value === undefined) delete process.env.HUB_FS_CACHE;
  else process.env.HUB_FS_CACHE = value;
  // The runner reads the config in memory, including when node_modules is read-only.
  const config = await resolveConfig({ configFile, configLoader: 'runner', mode: 'test', logLevel: 'silent' }, 'serve', 'test', 'test');
  return (config as unknown as { test?: { fsModuleCache?: unknown } }).test?.fsModuleCache;
};

test('the module cache is off unless HUB_FS_CACHE is 1', async () => {
  expect(await fsModuleCache(undefined)).toBe(false);
  for (const v of ['', '0', 'true', 'yes', 'on']) expect([v, await fsModuleCache(v)]).toEqual([v, false]);
  expect(await fsModuleCache('1')).toBe(true);
}, 60_000);
