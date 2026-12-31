// Under All realms the side panel's new chat goes to the computer's own realm, by the same rule as New and Browsers (kit/chat realmPlace):
// Global only for a computer in no realm; in several the person's pick, and nothing is made before there is one.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from 'vitest';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock } from './fake';
import type { AskStore } from './logic';

beforeEach(() => { resetSignHoldsForTests(); });

const ACCOUNT = '64f0ada00000000000000001';
const R1 = 'f1f1f1f1f1f1f1f1f1f1f1f1', R2 = 'f2f2f2f2f2f2f2f2f2f2f2f2', R3 = 'f3f3f3f3f3f3f3f3f3f3f3f3';

function world(realms: string[] | undefined, top = 'all') {
  const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: top, name: 'atlas' };
  let st: AskStore = { v: 1, a: {} };
  const store: StoreIO = { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 10, ...(realms ? { realms } : {}), script: [[{ k: 'text', text: 'ok' }]] as any }, clock);
  const flush = async (ms = 0) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await drain();
    for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
  };
  const page = (ownRealm = true) => new AskEngine(slot, agent, store, clock, { ownRealm });
  const madeIn = () => agent.log.filter((x) => x[0] === 'create').map((x) => x[1][2]);
  /** Every message sent into a chat that exists: its session, its text and the realm it went to. */
  const turns: [string, string, string][] = [];
  const turn = agent.turn.bind(agent);
  (agent as any).turn = (...a: any[]) => { turns.push([a[0], a[1], a[3]]); return (turn as any)(...a); };
  return { agent, eng: page(), page, flush, madeIn, turns };
}
const start = async (realms: string[] | undefined, top?: string) => { const w = world(realms, top); w.eng.open(); await w.flush(200); return w; };
const say = async (w: Awaited<ReturnType<typeof start>>) => { expect(w.eng.send('hi')).toBe(true); await w.flush(2000); };

describe('a new chat of the side panel under All realms', () => {
  it.each([['in no realm: Global', [], 'global'], ['in one realm: that one', [R1], R1]])('%s', async (_n, realms, want) => {
    const w = await start(realms);
    expect(w.eng.getSnapshot().phase).toBe('ready');
    await say(w);
    expect(w.madeIn()).toEqual([want]);
  });

  it('in several: nothing is made until one is picked, then it is made there', async () => {
    const w = await start([R1, R2]);
    expect(w.eng.getSnapshot().blocked?.key).toBe('ask.pickRealmTop');
    expect(w.eng.realmFacts).toEqual({ computer: [R1, R2], allowed: null, pinned: null });
    w.eng.pickRealm(R3);
    await w.flush(200);
    expect(w.eng.getSnapshot().blocked?.key).toBe('ask.pickRealmTop');
    w.eng.pickRealm(R2);
    await w.flush(200);
    expect(w.eng.getSnapshot().phase).toBe('ready');
    await say(w);
    expect(w.madeIn()).toEqual([R2]);
  });

  it('a start that names its realm is made there: with none picked, over a pick in the panel, and beside a chat of another realm', async () => {
    const w = await start([R1, R2]);
    const told: string[] = [];
    const ask = (text: string, realm: string) => w.eng.queueStart(text, (o) => told.push(o), undefined, undefined, undefined, undefined, realm);
    ask('one', R2);
    w.eng.pickRealm(R1);
    await w.flush(2000);
    expect(w.madeIn()).toEqual([R2]);
    ask('two', R1);
    await w.flush(2000);
    expect(w.madeIn()).toEqual([R2, R1]);
    w.eng.newConversation();
    await w.flush(200);
    w.eng.pickRealm(R1);
    await w.flush(200);
    ask('three', R2);
    await w.flush(2000);
    expect(w.madeIn()).toEqual([R2, R1, R2]);
    expect(told).toEqual(['sent', 'sent', 'sent']);
  });

  it('a start over a first message that was not sent: made in the realm it names, not where that message stands', async () => {
    const w = await start([R1, R2]);
    w.eng.pickRealm(R1);
    await w.flush(200);
    const a = w.agent as any;
    a.o.createRefuse = { status: 400, code: 'bad_request' };
    a.lost.refuse = false;
    expect(w.eng.send('stands here unsent')).toBe(true);
    await w.flush(2000);
    expect(Object.values(w.eng.getSnapshot().conv.users).map((u) => u.state)).toEqual(['notSent']);
    const before = w.madeIn().length, told: string[] = [];
    w.eng.queueStart('there', (o) => told.push(o), undefined, undefined, undefined, undefined, R2);
    await w.flush(3000);
    expect(w.madeIn().slice(before)).toEqual([R2]);
    expect(told).toEqual(['sent']);
  });

  it('a start for a realm the agent does not reach is not sent anywhere', async () => {
    const limited = async (realms: string[], only: string[]) => {
      const w = world(realms), a = w.agent as any, status = a.authStatus.bind(a);
      a.authStatus = async () => ({ ...(await status()), restriction: 'realms', realm_ids: only });
      w.eng.open();
      await w.flush(200);
      return w;
    };
    // Its login is limited to R1; then: the computer has left R3 meanwhile, and R1 stands picked in the panel.
    const one = await limited([R1, R2], [R1]), two = await start([R1, R2]);
    expect(one.eng.realmFacts.allowed).toEqual([R1]);
    two.eng.pickRealm(R1);
    await two.flush(200);
    for (const [w, realm] of [[one, R2], [two, R3]] as const) {
      const told: string[] = [];
      w.eng.queueStart('there', (o) => told.push(o), undefined, undefined, undefined, undefined, realm);
      await w.flush(3000);
      expect(told).toEqual(['notSent']);
      expect(w.madeIn()).toEqual([]);
    }
  });

  it('a start for a realm the computer joined after the panel was opened: the computer is read once more, and it goes there', async () => {
    const w = await start([R1, R2]), a = w.agent as any, told: string[] = [];
    w.eng.pickRealm(R1);
    await w.flush(200);
    a.o.realms = [R1, R2, R3];
    w.eng.queueStart('there', (o) => told.push(o), undefined, undefined, undefined, undefined, R3);
    await w.flush(3000);
    expect(told).toEqual(['sent']);
    expect(w.madeIn()).toEqual([R3]);
  });

  describe('the agent\'s login is limited, and the panel was opened before that changed', () => {
    const limited = async (realms: string[], only: string[]) => {
      const w = world(realms), a = w.agent as any, status = a.authStatus.bind(a), reach = { only };
      a.authStatus = async () => ({ ...(await status()), restriction: 'realms', realm_ids: reach.only });
      w.eng.open();
      await w.flush(200);
      const told: string[] = [];
      const ask = async (realm: string) => { w.eng.queueStart('there', (o) => told.push(o), undefined, undefined, undefined, undefined, realm); await w.flush(3000); };
      return { ...w, eng: w.eng, a, reach, told, ask };
    };

    it('signed in again with the realm: the next start goes there', async () => {
      const w = await limited([R1], [R2]);
      await w.ask(R1);
      expect(w.told).toEqual(['notSent']);
      w.reach.only = [R1];
      await w.ask(R1);
      expect(w.told).toEqual(['notSent', 'sent']);
      expect(w.madeIn()).toEqual([R1]);
    });

    it('the computer joined the realm it reaches: the start goes there', async () => {
      const w = await limited([R1], [R2]);
      w.a.o.realms = [R1, R2];
      await w.ask(R2);
      expect(w.told).toEqual(['sent']);
      expect(w.madeIn()).toEqual([R2]);
    });

    it('the read never answers: the start ends, not sent', async () => {
      const w = await limited([R1], [R2]);
      w.a.computer = () => new Promise(() => undefined);
      await w.ask(R2);
      await w.flush(60_000);
      expect(w.told).toEqual(['notSent']);
    });
  });

  it('a start after a page load, with a chat kept from before: in its own realm, not refused', async () => {
    const w = await start([R1, R2]);
    w.eng.pickRealm(R1);
    await w.flush(200);
    await say(w);
    const eng = w.page(), told: string[] = [];
    eng.open();
    eng.queueStart('next', (o) => told.push(o), undefined, undefined, undefined, undefined, R2);
    await w.flush(2000);
    expect(w.madeIn()).toEqual([R1, R2]);
    expect(told).toEqual(['sent']);
  });

  it('another pick moves the empty chat, also one made while the first is being checked', async () => {
    const w = await start([R1, R2, R3]);
    w.eng.pickRealm(R1);
    await w.flush(200);
    w.eng.pickRealm(R2);
    w.eng.pickRealm(R3);
    await w.flush(200);
    expect(w.eng.getSnapshot().phase).toBe('ready');
    await say(w);
    expect(w.madeIn()).toEqual([R3]);
  });

  it('a chat that has begun stays in its realm', async () => {
    const w = await start([R1, R2]);
    w.eng.pickRealm(R1);
    await w.flush(200);
    await say(w);
    w.eng.pickRealm(R2);
    await w.flush(200);
    expect(w.eng.realmUsed).toBe(R1);
    expect(w.eng.record?.r).toBe(R1);
  });

  it('its realms could not be read: said, with Try again, and never Global', async () => {
    const w = await start(undefined);
    expect(w.eng.getSnapshot().blocked).toMatchObject({ key: 'ask.realmsUnread', act: 'retry' });
    expect(w.madeIn()).toEqual([]);
  });
});

describe('the chats made before, when All realms meant Global', () => {
  type W = ReturnType<typeof world>;
  /** One finished chat, made as before the rule: in Global. */
  const old = async (w: W) => {
    const eng = w.page(false);
    eng.open();
    await w.flush(200);
    expect(eng.send('old one')).toBe(true);
    await w.flush(2000);
    const rec = eng.record!;
    expect(rec.r).toBe('global');
    eng.end();
    return rec;
  };
  const opened = async (w: W) => { const eng = w.page(); eng.open(); await w.flush(300); return eng; };
  const recent = async (w: W, eng: AskEngine) => { eng.loadRecent(); await w.flush(50); return eng.getSnapshot(); };

  it('a computer in one realm: it opens by itself, an answer goes to Global, a new chat to the computer\'s realm', async () => {
    const w = world([R1]), was = await old(w);
    const eng = await opened(w);
    expect(eng.record?.s).toBe(was.s);
    expect(eng.realmUsed).toBe('global');
    expect((await recent(w, eng)).recent).toEqual([expect.objectContaining({ k1: was.k1, title: 'old one' })]);
    expect((await recent(w, eng)).recent![0]).not.toHaveProperty('realm');
    expect(eng.send('go on')).toBe(true);
    await w.flush(2000);
    expect(w.turns.at(-1)).toEqual([was.s, 'go on', 'global']);
    eng.newConversation();
    await w.flush(200);
    expect(eng.send('new one')).toBe(true);
    await w.flush(2000);
    expect(w.madeIn()).toEqual(['global', R1]);
    // Both stand there now, each with its realm; the old one opens in its own again, and is answered there.
    expect((await recent(w, eng)).recent!.map((r) => r.realm)).toEqual([R1, 'global']);
    expect(eng.openConversation(was.k1)).toBe(true);
    await w.flush(500);
    expect(eng.record?.s).toBe(was.s);
    expect(eng.send('and again')).toBe(true);
    await w.flush(2000);
    expect(w.turns.at(-1)).toEqual([was.s, 'and again', 'global']);
  });

  it('a computer in several: it opens without a choice, a new chat asks, and a pick never moves the open one', async () => {
    const w = world([R1, R2]), was = await old(w);
    const eng = await opened(w);
    expect(eng.record?.s).toBe(was.s);
    expect(eng.getSnapshot().phase).toBe('ready');
    eng.pickRealm(R1);
    await w.flush(200);
    expect(eng.record?.s).toBe(was.s);
    expect(eng.send('go on')).toBe(true);
    await w.flush(2000);
    expect(w.turns.at(-1)).toEqual([was.s, 'go on', 'global']);
    eng.newConversation();
    await w.flush(200);
    expect(eng.getSnapshot().phase).toBe('ready');
    expect(eng.send('new one')).toBe(true);
    await w.flush(2000);
    expect(w.madeIn()).toEqual(['global', R1]);
  });

  it('a computer in several, none picked: New chat asks for the realm, the old one opens from the list all the same', async () => {
    const w = world([R1, R2]), was = await old(w);
    const eng = await opened(w);
    eng.newConversation();
    await w.flush(200);
    expect(eng.getSnapshot().blocked?.key).toBe('ask.pickRealmTop');
    expect(eng.openConversation(was.k1)).toBe(true);
    await w.flush(500);
    expect(eng.getSnapshot().phase).toBe('ready');
    expect(eng.record?.s).toBe(was.s);
  });

  it('one realm cannot be read: it is named, its chats stay in the list, the others have their titles; read again it is well', async () => {
    const w = world([R1]);
    await old(w);
    const eng = await opened(w);
    eng.newConversation();
    await w.flush(200);
    expect(eng.send('new one')).toBe(true);
    await w.flush(2000);
    const all = w.agent.sessions.bind(w.agent);
    (w.agent as any).sessions = (realm: string, page?: number) => (realm === R1 ? Promise.reject({ status: 503, code: 'unavailable' }) : all(realm, page));
    const bad = await recent(w, eng);
    expect(bad.recentUnread).toEqual([R1]);
    expect(bad.recent!.map((r) => [r.realm, r.title])).toEqual([[R1, ''], ['global', 'old one']]);
    (w.agent as any).sessions = all;
    const good = await recent(w, eng);
    expect(good.recentUnread).toBeUndefined();
    expect(good.recent!.map((r) => r.title)).toEqual(['new one', 'old one']);
  });

  it('the realm of the last chat does not answer: that is said, and Try again opens it', async () => {
    const w = world([R1]);
    w.eng.open();
    await w.flush(200);
    await say(w as any);
    w.eng.end();
    const probe = w.agent.probe.bind(w.agent);
    let down = true;
    (w.agent as any).probe = (realm: string) => (down && realm === R1 ? Promise.reject({ status: 403, code: 'forbidden' }) : probe(realm));
    const eng = await opened(w);
    expect(eng.getSnapshot().blocked).toMatchObject({ act: 'retry' });
    down = false;
    eng.open();
    await w.flush(500);
    expect(eng.getSnapshot().phase).toBe('ready');
    expect(eng.record?.r).toBe(R1);
  });
});

it('without the choice in the message box (ownRealm off) all is as before: a new chat under All realms goes to Global', async () => {
  const w = world([R1, R2]), eng = w.page(false);
  eng.open();
  await w.flush(200);
  expect(eng.send('hi')).toBe(true);
  await w.flush(2000);
  expect(w.madeIn()).toEqual(['global']);
});

it('one realm at the top: that one, and a pick changes nothing', async () => {
  const w = await start([R1, R2], R1);
  w.eng.pickRealm(R2);
  await say(w);
  expect(w.madeIn()).toEqual([R1]);
});
