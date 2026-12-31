// The terminal loads its pages' views ahead with the web's preloadPage: the read ahead of the web's page files stays out of it.
import { afterEach, expect, test } from 'bun:test';
import { installHostEnv, resetHostEnvForTests } from '../core/host-env';
import { installTermEnv } from '../term/env/session';
import { preloadPage } from './preload';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  resetHostEnvForTests({ unresolved: true });
  installTermEnv();
});

test('Home ahead in a terminal: its view loads, no page file is asked for and no document is read', () => {
  resetHostEnvForTests({ unresolved: true });
  installHostEnv({ browserPage: false } as Parameters<typeof installHostEnv>[0]);
  const asked: unknown[] = [];
  globalThis.fetch = ((u: unknown) => {
    asked.push(u);
    return Promise.reject(new Error('no network here'));
  }) as typeof fetch;
  let loads = 0;
  preloadPage({
    id: 'home',
    load: () => {
      loads++;
      return Promise.resolve({ default: () => null });
    },
  });
  expect(loads).toBe(1);
  expect(asked).toEqual([]);
});
