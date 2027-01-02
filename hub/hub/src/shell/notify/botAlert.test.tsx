// Vitest: the Bot waiting alert (botAlert.ts). One alert per thing that waits, whichever tab finds it; never for a first
// look at a computer, nor for what the first look after coming back finds; fixed words. notifyAlert's own rules (on, away,
// passcode) are alert-lock.test.ts's: a spy here. Which tab reads while hidden: botWatch.test.ts.
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BotWaits } from '@core/shell';
import type * as CoreShell from '@core/shell';
import strings from '../strings.en.json';

const world = vi.hoisted(() => ({ alerts: [] as { tag?: string }[], state: 'on', otherShown: false }));
vi.mock('./alert', () => ({ notifyAlert: async (_kind: string, a: { tag?: string }) => { world.alerts.push(a); return true; } }));
vi.mock('./botWatch', () => ({ otherHubShown: async () => world.otherShown, startBotWatch: () => () => undefined, watchName: () => 'w' }));
vi.mock('@core/shell', async (orig) => ({ ...(await orig<typeof CoreShell>()), currentStatus: () => ({ state: world.state }) }));

const { FOCUS_GRACE_MS, newWaits, useBotWaitingAlert, writeDown } = await import('./botAlert');
const { setChoice } = await import('@core/shell');

const UID = 'u1';
const SCOPE = 'u1\u0000all';
const waits = (at: number, states: Record<string, number>, computer = 'c1', bots = [`${computer}~global~b1`]): BotWaits => ({ computer, at, bots: new Set(bots), states: new Map(Object.entries(states)) });
const gate = (id: string, computer = 'c1'): string => `${computer}~global~b1~gate:${id}:1`;
const CHAT = 'c1~global~b1~chat:tg';

let seen: DocumentVisibilityState = 'visible';
/** The Hub's window has the focus. */
let atIt = true;
/** The tab goes to the background, or comes back, as the browser tells it. */
function turn(to: DocumentVisibilityState): void { seen = to; document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); }
const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 5));
function tab(first: readonly BotWaits[] | undefined) {
  const h = renderHook(({ w, s, u }: { w: readonly BotWaits[] | undefined; s: string; u: string }) => useBotWaitingAlert(w, s, u, 'w'), { initialProps: { w: first, s: SCOPE, u: UID } });
  return { ...h, answer: async (w: readonly BotWaits[] | undefined, s = SCOPE) => { h.rerender({ w, s, u: UID }); await flush(); } };
}

beforeEach(() => {
  world.alerts = [];
  world.state = 'on';
  world.otherShown = false;
  seen = 'visible';
  setChoice(UID, 'bots', '[]');
  atIt = true;
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => seen);
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => seen === 'hidden');
  vi.spyOn(document, 'hasFocus').mockImplementation(() => atIt && seen === 'visible');
});
afterEach(() => { vi.restoreAllMocks(); });

describe('newWaits', () => {
  it('names a new approval, the same one asked again, and one more group; nothing for fewer or the same', () => {
    expect(newWaits(waits(1, {}), waits(2, { [gate('g')]: 1 }))).toEqual([`${gate('g')}=1`]);
    expect(newWaits(waits(1, { [gate('g')]: 1 }), waits(2, { [gate('g')]: 1 }))).toEqual([]);
    expect(newWaits(waits(1, { [gate('g')]: 1 }), waits(2, { 'c1~global~b1~gate:g:2': 1 }))).toEqual(['c1~global~b1~gate:g:2=1']);
    expect(newWaits(waits(1, { [CHAT]: 1 }), waits(2, { [CHAT]: 2 }))).toEqual([`${CHAT}=2`]);
    expect(newWaits(waits(1, { [CHAT]: 2 }), waits(2, { [CHAT]: 1 }))).toEqual([]);
    expect(newWaits(undefined, waits(2, { [CHAT]: 1 }))).toEqual([`${CHAT}=1`]);
  });
});

describe('writeDown', () => {
  it('says once what is written down; keeps the newest 50 lines', () => {
    const one = writeDown([], waits(10, { [gate('g')]: 1 }), [`${gate('g')}=1`]);
    expect(one.unsaid).toEqual([`${gate('g')}=1`]);
    expect(writeDown(one.said, waits(20, { [gate('g')]: 1 }), [`${gate('g')}=1`])).toEqual({ said: one.said, unsaid: [] });
    const many = Array.from({ length: 60 }, (_, i) => `${gate('g' + i)}=1`);
    expect(writeDown([], waits(1, {}), many).said).toHaveLength(50);
  });

  it('a chat app with fewer groups than said ends its line, so the next group is said; an older answer ends nothing', () => {
    const { said } = writeDown([], waits(10, { [CHAT]: 1 }), [`${CHAT}=1`]);
    expect(writeDown(said, waits(5, {}), []).said).toEqual(said);
    expect(writeDown(said, waits(20, {}, 'c2'), []).said).toEqual(said);
    // However late the line was written: it has the time of its answer.
    const over = writeDown(said, waits(11, {}), []);
    expect(over.said).toEqual([]);
    expect(writeDown(over.said, waits(30, { [CHAT]: 1 }), [`${CHAT}=1`]).unsaid).toEqual([`${CHAT}=1`]);
  });

  it('an answer that does not list the Bot (another realm\'s, of the same computer) leaves its chat line as it is', () => {
    const { said } = writeDown([], waits(10, { [CHAT]: 1 }), [`${CHAT}=1`]);
    expect(writeDown(said, waits(20, {}, 'c1', ['c1~aaaaaaaaaaaaaaaaaaaaaaaa~b2']), []).said).toEqual(said);
  });

  it('three groups said, one let in: two is not said again by another tab; a third one is', () => {
    const three = writeDown([], waits(10, { [CHAT]: 3 }), [`${CHAT}=3`]).said;
    const two = writeDown(three, waits(20, { [CHAT]: 2 }), []).said;
    // With the time of the answer that lowered it: an older one, arriving late, does not end it.
    expect(two).toEqual([`20 ${CHAT}=2`]);
    expect(writeDown(two, waits(15, {}), []).said).toEqual(two);
    // The other tab last saw none.
    expect(writeDown(two, waits(30, { [CHAT]: 2 }), [`${CHAT}=2`]).unsaid).toEqual([]);
    expect(writeDown(two, waits(40, { [CHAT]: 3 }), [`${CHAT}=3`])).toEqual({ said: [`40 ${CHAT}=3`], unsaid: [`${CHAT}=3`] });
  });
});

describe('useBotWaitingAlert', () => {
  it('nothing for the first look; one alert, in fixed words, for what begins after it; never again for the same thing', async () => {
    const h = tab([waits(1, { [gate('old')]: 1 })]);
    await flush();
    expect(world.alerts).toEqual([]);
    await h.answer([waits(2, { [gate('old')]: 1, [gate('new')]: 1 })]);
    expect(world.alerts).toEqual([{ title: strings['alert.botTitle'], body: strings['alert.botBody'], tag: expect.stringMatching(/^waiting:/), to: '/bots' }]);
    await h.answer([waits(3, { [gate('old')]: 1, [gate('new')]: 1 })]);
    await h.answer([waits(4, {})]);
    await h.answer([waits(5, { [gate('new')]: 1 })]);
    expect(world.alerts).toHaveLength(1);
  });

  it('an approval that ends as another begins still alerts (the count did not move); things found together are one alert', async () => {
    const h = tab([waits(1, { [gate('a')]: 1 })]);
    await h.answer([waits(2, { [gate('b')]: 1 })]);
    expect(world.alerts).toHaveLength(1);
    await h.answer([waits(3, { [gate('c')]: 1, [gate('d')]: 1 })]);
    expect(world.alerts).toHaveLength(2);
    expect(world.alerts[0]?.tag).not.toBe(world.alerts[1]?.tag);
  });

  it('hidden: alerts; and back in front, neither the same thing nor one found by the first look alerts late', async () => {
    const t0 = Date.now();
    const h = tab([waits(t0 - 1000, {})]);
    await flush();
    turn('hidden');
    await h.answer([waits(t0 - 500, { [gate('a')]: 1 })]);
    expect(world.alerts).toHaveLength(1);
    await flush();
    turn('visible');
    await flush();
    await h.answer([waits(Date.now(), { [gate('a')]: 1, [gate('b')]: 1 })]);
    expect(world.alerts).toHaveLength(1);
    // The next look is an ordinary one again.
    await flush();
    await h.answer([waits(Date.now(), { [gate('a')]: 1, [gate('b')]: 1, [gate('c')]: 1 })]);
    expect(world.alerts).toHaveLength(2);
  });

  it('back for a moment, then on to another window before the lists were read again: what begins then is said', async () => {
    const h = tab([waits(Date.now() - 1000, {})]);
    await flush();
    turn('hidden');
    turn('visible');
    await flush();
    atIt = false; // the Hub's window is still on the screen, the person is in another one
    await h.answer([waits(Date.now(), { [gate('a')]: 1 })]);
    await new Promise((r) => setTimeout(r, FOCUS_GRACE_MS + 50));
    await flush();
    expect(world.alerts).toHaveLength(1);
  });

  it('back, and the first answer comes a moment before the window has its focus: the page shows it, nothing is said', async () => {
    const h = tab([waits(Date.now() - 1000, {})]);
    await flush();
    turn('hidden');
    atIt = false;
    turn('visible');
    await h.answer([waits(Date.now() + 1, { [gate('a')]: 1 })]);
    atIt = true;
    await new Promise((r) => setTimeout(r, FOCUS_GRACE_MS));
    await flush();
    expect(world.alerts).toEqual([]);
    // And it is written down as seen: no other tab says it.
    turn('hidden');
    tab([waits(Date.now() + 2, { [gate('a')]: 1 })]);
    await flush();
    expect(world.alerts).toEqual([]);
  });

  it('two tabs: what one said, or showed, the other does not say; what neither did, it does', async () => {
    const a = tab([waits(1, {})]);
    const b = tab([waits(1, {})]);
    await a.answer([waits(2, { [gate('g')]: 1 })]);
    await b.answer([waits(3, { [gate('g')]: 1 })]);
    expect(world.alerts).toHaveLength(1);
    // A tab opened now shows what waits: the hidden one never says it.
    tab([waits(4, { [gate('g')]: 1, [gate('h')]: 1 })]);
    await flush();
    await b.answer([waits(5, { [gate('g')]: 1, [gate('h')]: 1 })]);
    expect(world.alerts).toHaveLength(1);
    await b.answer([waits(6, { [gate('i')]: 1 })]);
    expect(world.alerts).toHaveLength(2);
  });

  it('two tabs finding it at the same moment say it once', async () => {
    const a = tab([waits(1, {})]);
    const b = tab([waits(1, {})]);
    a.rerender({ w: [waits(2, { [gate('g')]: 1 })], s: SCOPE, u: UID });
    b.rerender({ w: [waits(2, { [gate('g')]: 1 })], s: SCOPE, u: UID });
    await flush();
    expect(world.alerts).toHaveLength(1);
  });

  it('hidden while another Hub tab is shown: silent, and it leaves the thing for that tab to say', async () => {
    const h = tab([waits(1, {})]);
    turn('hidden');
    world.otherShown = true;
    await h.answer([waits(2, { [gate('g')]: 1 })]);
    expect(world.alerts).toEqual([]);
    turn('visible');
    const other = tab([waits(1, {})]);
    await other.answer([waits(Date.now() + 1000, { [gate('g')]: 1 })]);
    expect(world.alerts).toHaveLength(1);
  });

  it('left to a shown Hub tab that closes before it saw it: the hidden one says it at its next look, once', async () => {
    const h = tab([waits(1, { [CHAT]: 1 })]);
    await flush();
    turn('hidden');
    world.otherShown = true;
    await h.answer([waits(2, { [gate('g')]: 1, [CHAT]: 2 })]);
    await h.answer([waits(3, { [gate('g')]: 1, [CHAT]: 2 })]);
    expect(world.alerts).toEqual([]);
    world.otherShown = false;
    await h.answer([waits(4, { [gate('g')]: 1, [CHAT]: 2 })]);
    expect(world.alerts).toHaveLength(1);
    await h.answer([waits(5, { [gate('g')]: 1, [CHAT]: 2 })]);
    expect(world.alerts).toHaveLength(1);
  });

  it('left to a shown tab, and an answer that comes back in front before that is settled: shown there, never said late', async () => {
    const t0 = Date.now();
    const h = tab([waits(t0 - 1000, {})]);
    await flush();
    turn('hidden');
    world.otherShown = true;
    h.rerender({ w: [waits(t0 - 500, { [gate('g')]: 1 })], s: SCOPE, u: UID });
    turn('visible');
    h.rerender({ w: [waits(Date.now() + 1, { [gate('g')]: 1 })], s: SCOPE, u: UID });
    await flush();
    world.otherShown = false;
    await h.answer([waits(Date.now() + 1000, { [gate('g')]: 1 })]);
    turn('hidden');
    await h.answer([waits(Date.now() + 2000, { [gate('g')]: 1 })]);
    expect(world.alerts).toEqual([]);
  });

  it('two answers left to a shown tab in a row: one more group is still said when it closes', async () => {
    const h = tab([waits(1, { [CHAT]: 1 })]);
    await flush();
    turn('hidden');
    world.otherShown = true;
    h.rerender({ w: [waits(2, { [CHAT]: 2 })], s: SCOPE, u: UID });
    h.rerender({ w: [waits(3, { [CHAT]: 3 })], s: SCOPE, u: UID });
    await flush();
    world.otherShown = false;
    await h.answer([waits(4, { [CHAT]: 2 })]);
    expect(world.alerts).toHaveLength(1);
  });

  it('what was seen while alerts were off is not said once they are on, by any tab; a chat app that emptied meanwhile starts anew', async () => {
    const h = tab([waits(1, {})]);
    await h.answer([waits(2, { [CHAT]: 2 })]);
    expect(world.alerts).toHaveLength(1);
    world.state = 'off';
    await h.answer([waits(3, { [gate('old')]: 1 })]);
    world.state = 'on';
    await h.answer([waits(4, { [gate('old')]: 1, [CHAT]: 1 })]);
    expect(world.alerts).toHaveLength(2); // the new group
    turn('hidden');
    tab([waits(5, { [gate('old')]: 1, [CHAT]: 1 })]);
    await flush();
    expect(world.alerts).toHaveLength(2);
  });

  it('another account or realm, or alerts off, while an answer waits to be settled: it is not said', async () => {
    const h = tab([waits(1, {})]);
    await flush();
    h.rerender({ w: [waits(2, { [gate('g')]: 1 })], s: SCOPE, u: UID });
    h.rerender({ w: [], s: 'u1\u0000a1b2c3d4e5f60718293a4b5c', u: UID });
    await flush();
    expect(world.alerts).toEqual([]);
  });

  it('a hidden tab\'s first look says what no tab said or showed, and nothing else', async () => {
    const shown = tab([waits(1, { [gate('a')]: 1 })]);
    await flush();
    shown.unmount();
    turn('hidden');
    tab([waits(2, { [gate('a')]: 1 })]);
    await flush();
    expect(world.alerts).toEqual([]);
    tab([waits(3, { [gate('a')]: 1, [gate('b')]: 1 })]);
    await flush();
    expect(world.alerts).toHaveLength(1);
  });

  it('a list not known (failed) in between says nothing and forgets nothing', async () => {
    const h = tab([waits(1, { [gate('a')]: 1 })]);
    await h.answer([]);
    await h.answer([waits(2, { [gate('a')]: 1 })]);
    await h.answer(undefined);
    await h.answer([waits(3, { [gate('a')]: 1 })]);
    expect(world.alerts).toEqual([]);
  });

  it('another account or realm is a first look; alerts off says nothing and writes nothing down', async () => {
    const h = tab([waits(1, {})]);
    await h.answer([waits(2, { [gate('a')]: 1 })], 'u1\u0000a1b2c3d4e5f60718293a4b5c');
    expect(world.alerts).toEqual([]);
    world.state = 'off';
    setChoice(UID, 'bots', '[]');
    await h.answer([waits(3, { [gate('b')]: 1 })], 'u1\u0000a1b2c3d4e5f60718293a4b5c');
    expect(world.alerts).toEqual([]);
    expect(localStorage.getItem(`hub_notify_shown:${UID}:bots`)).toBe('[]');
  });
});

describe('a message of a Bot nobody has seen', () => {
  const news = (seq: number) => ({ ['c1~global~b1~new:uid-1']: seq });

  it('two computers with news: the second alert takes the place of the first, so one stands', async () => {
    const at = (computer: string, t: number, things: Record<string, number>) => ({ ...waits(t, things), computer });
    const h = tab([at('c1', 1, {}), at('c2', 1, {})]);
    await flush();
    await h.answer([at('c1', 2, news(4)), at('c2', 2, { ['c2~global~b2~new:uid-2']: 9 })]);
    expect(new Set(world.alerts.map((a) => a.tag)).size).toBe(1);
  });

  it('alerts once, with words of its own, and again only for a later one', async () => {
    const h = tab([waits(1, {})]);
    await flush();
    turn('hidden');
    await h.answer([waits(2, news(6))]);
    expect(world.alerts).toEqual([expect.objectContaining({ title: strings['alert.newTitle'], body: strings['alert.newBody'] })]);
    await h.answer([waits(3, news(6))]);
    expect(world.alerts).toHaveLength(1);
    await h.answer([waits(4, news(9))]);
    expect(world.alerts).toHaveLength(2);
  });

  it('found together with an approval it is one alert, about what waits', async () => {
    const h = tab([waits(1, {})]);
    await flush();
    turn('hidden');
    await h.answer([waits(2, { ...news(6), [gate('g')]: 1 })]);
    expect(world.alerts).toEqual([expect.objectContaining({ title: strings['alert.botTitle'] })]);
  });
});
