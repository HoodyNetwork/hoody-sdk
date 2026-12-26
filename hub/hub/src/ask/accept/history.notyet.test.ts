// A chat whose first answer still runs has no saved history on its computer yet: the agent answers 404 for it. Opening such a chat
// (New chat goes to it at once) is not "can't reach" and not "couldn't open this chat": it is read again. Any other failure of the
// same read still says so.
import { afterEach, expect, it } from 'vitest';
import type { AskEngine } from '../engine';
import { world, type World } from './env';

let w: World | null = null;
afterEach(() => { w?.dispose(); w = null; });

type Calls = Record<string, (...a: unknown[]) => unknown>;
type Held = { rec: { ph: string; t: string | null }; save: () => void };

/** A chat whose record says that its own turn runs, on a computer that answers the history read with `error`. */
async function opened(error: unknown): Promise<{ eng: AskEngine; bands: string[]; reads: () => number; back: () => void }> {
  w = world({ script: [[{ k: 'text' as const, text: 'First.' }]] });
  const eng = await w.dock();
  eng.send('One');
  await w.flush(2500);
  const held = eng as unknown as Held;
  expect(held.rec.t).toBeTruthy();
  held.rec.ph = 'working';
  held.save();
  const agent = w.agent as unknown as Calls;
  const real = agent.transcript!;
  let n = 0;
  agent.transcript = () => { n += 1; return Promise.reject(error); };
  const bands: string[] = [];
  eng.subscribe(() => { const b = eng.getSnapshot().band?.k; if (b) bands.push(b); });
  eng.open();
  await w.flush(900);
  return { eng, bands, reads: () => n, back: () => { agent.transcript = real; } };
}

it('a history that is not written yet raises no line above the chat, and is read again until it is there', async () => {
  const { eng, bands, reads, back } = await opened({ status: 404, code: 'session_not_found' });
  expect(reads()).toBeGreaterThan(0);
  expect(bands).not.toContain('unreachable');
  back();
  await w!.flush(6000);
  expect(eng.getSnapshot().band).toBeNull();
  expect(eng.getSnapshot().conv.saved).toBeTruthy();
});

it('a history read that gets no answer says so', async () => {
  const { bands } = await opened({ status: 0, kind: 'unreachable', code: 'NETWORK' });
  expect(bands).toContain('unreachable');
});
