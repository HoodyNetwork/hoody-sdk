// Vitest: which chat the side chat's draft goes to after a reload of the tab (drafts.ts), on the real engine. Words come back beside the
// chat they were written for, or start a new one; they never go into another chat that stands there by then.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ACCOUNT = '64f0ada00000000000000001';
vi.mock('@core', async (real) => ({ ...(await real<object>()), capture: () => ({ account: '64f0ada00000000000000001' }) }));
import { draftFresh, draftGet, draftSet, markDraftFresh, notePrefill, oweFreshForDraft, reloadForTests } from './drafts';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock, scripts } from './fake';
import type { AskStore } from './logic';
import { slotKey } from './registry';

const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const k = slotKey(slot);

function memStore(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => structuredClone(st), write: (_a, s) => { if (s) st = structuredClone(s); } };
}
async function engine(from?: { store: StoreIO; agent: FakeAgent }) {
  const clock = manualClock();
  // A reload's engine draws past the first one's keys: two manual clocks draw the same keys.
  if (from) for (let i = 0; i < 10_000; i++) clock.random(1);
  const store = from?.store ?? memStore();
  const agent = from?.agent ?? new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM], script: Array.from({ length: 6 }, () => scripts.dashboard) }, clock);
  const eng = new AskEngine(slot, agent, store, clock);
  const flush = async (ms = 0) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  eng.open();
  return { eng, store, agent, flush };
}
type Made = Awaited<ReturnType<typeof engine>>;
/** The page goes and comes back: the memory is gone, the stored chats and the tab's storage stay. The panel mounts at once. */
async function reload(was: Made): Promise<Made> {
  window.dispatchEvent(new Event('pagehide'));
  was.eng.end();
  reloadForTests();
  const now = await engine(was);
  draftGet(k);
  oweFreshForDraft(k, now.eng);
  await now.flush(3000);
  return now;
}
async function withChat(words: string): Promise<Made> {
  const t = await engine();
  await t.flush();
  oweFreshForDraft(k, t.eng);
  t.eng.send(words);
  await t.flush(3000);
  return t;
}
/** The session each message went to. */
const turns = (a: FakeAgent) => a.log.filter((x) => x[0] === 'turn').map((x) => [(x as unknown as [string, string[]])[1][0], (x as unknown as [string, string[]])[1][1]]);
async function sendDraft(t: Made): Promise<string> {
  expect(t.eng.send(draftGet(k)!)).toBe(true);
  await t.flush(3000);
  return t.eng.record!.s!;
}

beforeEach(() => { resetSignHoldsForTests(); sessionStorage.clear(); reloadForTests(); });
afterEach(() => { reloadForTests(); sessionStorage.clear(); });

describe('after a reload the draft goes', () => {
  it('to the chat it was written in', async () => {
    const t = await withChat('original');
    const old = t.eng.record!.s!;
    draftSet(k, 'and one more');
    const t2 = await reload(t);
    expect(draftGet(k)).toBe('and one more');
    expect(await sendDraft(t2)).toBe(old);
  });

  it('to a new chat, for a page’s text the person wrote on', async () => {
    const t = await withChat('original');
    const old = t.eng.record!.s!;
    t.eng.wantFresh();
    draftSet(k, 'Schedule ');
    markDraftFresh(k, true);
    notePrefill(k, '', 'Schedule ', false, null);
    draftSet(k, 'Schedule a backup');
    await t.flush(500);
    const t2 = await reload(t);
    expect(await sendDraft(t2)).not.toBe(old);
    expect(turns(t.agent).filter(([s]) => s === old).map(([, w]) => w)).toEqual(['original']);
  });

  it('to the chat it was written in, with a page’s text on top that nobody touched', async () => {
    const t = await withChat('original');
    const old = t.eng.record!.s!;
    draftSet(k, 'and one more');
    // As the panel takes a page's text.
    const owed = draftFresh(k);
    t.eng.wantFresh();
    draftSet(k, 'and one more\nAbout this page');
    markDraftFresh(k, true);
    notePrefill(k, 'and one more', 'and one more\nAbout this page', owed, () => t.eng.releaseFresh());
    await t.flush(500);
    const t2 = await reload(t);
    expect(draftGet(k)).toBe('and one more');
    expect(await sendDraft(t2)).toBe(old);
  });

  it('to the chat it was written in, when the engine had ended before the page went', async () => {
    const t = await withChat('original');
    const old = t.eng.record!.s!;
    draftSet(k, 'and one more');
    t.eng.end();
    const t2 = await reload(t);
    expect(await sendDraft(t2)).toBe(old);
  });

  it('to a new chat where its own cannot be opened, also from the next engine of the slot', async () => {
    const t = await withChat('original');
    draftSet(k, 'and one more');
    window.dispatchEvent(new Event('pagehide'));
    t.eng.end();
    reloadForTests();
    draftGet(k);
    // Another chat stands there by now, and the draft's own is not in the list any more.
    const other = () => ({ record: { k1: 'k1-other' }, getSnapshot: () => ({ phase: 'ready' }), openConversation: () => false, owesFresh: () => false, wantFresh: vi.fn() });
    const first = other(), next = other();
    oweFreshForDraft(k, first);
    expect(first.wantFresh).toHaveBeenCalledTimes(1);
    oweFreshForDraft(k, next);
    expect(next.wantFresh).toHaveBeenCalledTimes(1);
  });

  it('to a new chat, where the person had pressed New chat, before or after writing', async () => {
    const t = await withChat('original');
    const old = t.eng.record!.s!;
    draftSet(k, 'something else');
    t.eng.newConversation();
    await t.flush(100);
    const t2 = await reload(t);
    expect(await sendDraft(t2)).not.toBe(old);
  });

  it('to its own chat, also when another tab has opened a different one since', async () => {
    const t = await withChat('first');
    const first = t.eng.record!;
    t.eng.newConversation();
    t.eng.send('second');
    await t.flush(3000);
    const second = t.eng.record!;
    expect(second.s).not.toBe(first.s);
    t.eng.openConversation(first.k1);
    await t.flush(3000);
    draftSet(k, 'for the first');
    const tab = await engine(t);
    await tab.flush(1000);
    tab.eng.openConversation(second.k1);
    await tab.flush(1000);
    tab.eng.end();
    const t2 = await reload(t);
    expect(await sendDraft(t2)).toBe(first.s);
  });
});
