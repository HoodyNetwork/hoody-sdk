// The model chosen last goes with the person: what stands in the vault, which of two choices wins, and that a failure changes nothing.
import { cryptReady } from '@core/cryptStore';
import { boot, calls, deferred, onFetch, settle, type Call, type Reply } from '@core/test/env';
import { choseModel, forgetLastForTests, lastModel } from '@kit/pickers/lastModel';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { startLastModelVault } from './lastModelVault';

const KEY = 'hoody.last-model';
let held: { value: string; etag: string } | null;
let down = false;
let n = 0;
function answer(c: Call): Reply {
  if (!c.url.includes(`/vault/keys/${KEY}`)) return { status: 404, body: {} };
  if (down) return { status: 503, body: {} };
  if (c.method === 'GET') {
    return held ? { status: 200, body: { data: { key: KEY, value: held.value, created_at: 'x', updated_at: 'x' } }, headers: { etag: held.etag } }
      : { status: 200, body: { data: { key: KEY, value: null, created_at: null, updated_at: null } } };
  }
  if (c.headers['if-none-match'] === '*' ? held : c.headers['if-match'] !== held?.etag) return { status: 412, body: { error: 'PRECONDITION_FAILED' } };
  held = { value: c.body.value as string, etag: `"v${++n}"` };
  return { status: 200, body: { data: { key: KEY, value: held.value } }, headers: { etag: held.etag } };
}
const puts = () => calls.filter((c) => c.method === 'PUT').length;
const waits = (what: () => void) => vi.waitFor(what, { timeout: 5000 });

let stop: () => void = () => undefined;
async function start(): Promise<void> { stop = startLastModelVault(); await settle(); }
beforeEach(async () => {
  held = null;
  down = false;
  boot();
  onFetch(answer);
  await cryptReady();
  forgetLastForTests();
});
afterEach(() => stop());

it('a choice is written a moment later, once, and holds the model, the level and the time alone', async () => {
  await start();
  expect(puts()).toBe(0);
  choseModel('openai/gpt-4o');
  choseModel('openai/gpt-5', 'high', 'GPT-5');
  await waits(() => expect(puts()).toBe(1));
  expect(JSON.parse(held!.value)).toEqual({ v: 1, model: 'openai/gpt-5', level: 'high', at: lastModel()!.at });
  choseModel('openai/gpt-4o');
  await waits(() => expect(JSON.parse(held!.value)).toMatchObject({ model: 'openai/gpt-4o' }));
});

it('a choice made while the one before is still being written follows by itself', async () => {
  await start();
  const gate = deferred();
  onFetch(async (c) => { if (c.method === 'PUT' && puts() === 1) await gate.p; return answer(c); });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  try {
    choseModel('openai/gpt-5');
    await waits(() => expect(puts()).toBe(1));
    choseModel('openai/gpt-4o');
    await vi.advanceTimersByTimeAsync(3000);
    expect(puts()).toBe(1);
    gate.res();
    await waits(() => expect(JSON.parse(held!.value)).toMatchObject({ model: 'openai/gpt-4o' }));
  } finally { vi.useRealTimers(); }
});

it('a later choice of another browser is taken, and not written back', async () => {
  held = { value: JSON.stringify({ v: 1, model: 'openai/gpt-5', level: 'high', at: Date.now() - 1000 }), etag: '"a"' };
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  try {
    await start();
    await waits(() => expect(lastModel()).toMatchObject({ spec: 'openai/gpt-5', level: 'high' }));
    await vi.advanceTimersByTimeAsync(5000);
    expect(puts()).toBe(0);
  } finally { vi.useRealTimers(); }
});

it('an earlier one gives way to the choice made here', async () => {
  held = { value: JSON.stringify({ v: 1, model: 'openai/gpt-5', at: 5 }), etag: '"a"' };
  choseModel('openai/gpt-4o');
  await start();
  await waits(() => expect(JSON.parse(held!.value)).toMatchObject({ model: 'openai/gpt-4o' }));
  expect(lastModel()?.spec).toBe('openai/gpt-4o');
});

it('a vault that can\'t be read, or holds something else, changes nothing here', async () => {
  choseModel('openai/gpt-4o');
  down = true;
  await start();
  expect(lastModel()?.spec).toBe('openai/gpt-4o');
  stop();
  down = false;
  forgetLastForTests();
  held = { value: 'not a choice', etag: '"a"' };
  await start();
  expect(lastModel()).toBeNull();
});
