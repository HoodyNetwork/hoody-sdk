/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import { scripts } from './fake';
import * as C from './conv';
import { world, type World } from './accept/env';

let w: World | null = null;
afterEach(() => { w?.dispose(); w = null; });

async function openOld(patch?: (w: World) => void) {
  w = world({ pace: 260, seed: scripts.seed });
  patch?.(w);
  const eng = w.pinned('s-old');
  eng.open();
  await w.flush(3000);
  return C.blocks(eng.getSnapshot().conv, 0) as any[];
}
const failedLines = (bs: any[]) => bs.filter((b) => b.k === 'outcome' && b.state === 'failed');

describe('a cold open keeps receipts independent from saved wording', () => {
  it('shows the saved failure marker without reviving an old ledger row', async () => {
    const bs = await openOld();
    expect(failedLines(bs)).toHaveLength(0);
    expect(bs.filter(b => b.k === 'user')).toHaveLength(2);
    expect(bs.some(b => b.k === 'reply' && b.text.includes('[response failed'))).toBe(true);
    expect(w!.agent.log.filter(x => x[0] === 'receipt')).toHaveLength(0);
  });
  it.each(['turns', 'receipt'])('an unavailable %s read proves nothing', async method => {
    const bs = await openOld(ctx => { (ctx.agent as any)[method] = () => Promise.reject({ status: 503 }); });
    expect(failedLines(bs)).toHaveLength(0);
    expect(bs.filter(b => b.k === 'user')).toHaveLength(2);
    expect(bs.some(b => b.k === 'reply' && b.text.includes('[response failed'))).toBe(true);
  });
  it.each(['', 'provider_error', undefined])('a list code of %s never substitutes for the receipt', async code => {
    const bs = await openOld(ctx => {
      const real = ctx.agent.turns.bind(ctx.agent);
      (ctx.agent as any).turns = (sid: string) => real(sid).then((b: any) => ({ ...b,
        turns: b.turns.map((t: any) => ({ ...t, error_code: code })) }));
    });
    expect(failedLines(bs)).toHaveLength(0);
    expect(bs.filter(b => b.k === 'user')).toHaveLength(2);
    expect(w!.agent.log.filter(x => x[0] === 'turn' || x[0] === 'command')).toHaveLength(0);
  });
  it('Check again retries the reads without sending anything', async () => {
    const bs = await openOld(ctx => {
      const real = ctx.agent.turns.bind(ctx.agent);
      let tries = 0;
      (ctx.agent as any).turns = (sid: string) => ++tries === 1 ? Promise.reject({ status: 503 }) : real(sid);
    });
    expect(failedLines(bs)).toHaveLength(0);
    const eng = w!.pinned('s-old');
    eng.open();
    await w!.flush(500);
    eng.checkOutcome();
    await w!.flush(500);
    expect(failedLines(C.blocks(eng.getSnapshot().conv, 0))).toHaveLength(0);
    expect(eng.getSnapshot().conv.saved?.closed.filter(b => b.k === 'user')).toHaveLength(2);
    expect(w!.agent.log.filter(x => x[0] === 'turn' || x[0] === 'command')).toHaveLength(0);
  });
});
