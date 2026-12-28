// The pair (pair.ts): a chat with working windows beside it. The rules as examples, then as properties over long random runs of what a
// person can do (press, use, keep, close, undo, bring to the front, another size), each run from a printed seed.
import { describe, expect, it } from 'vitest';
import { MAX_SLOTS, type Tile } from './boards';
import {
  askTarget, bars, BOT_SIZE, CHAT, CHAT_LEAST, CHAT_READ, CHAT_SIZE, chatRange, chatWidth, close, emptyPair, enlarge, evenSplit, isSide, keep, MAX_WINDOWS, order, place, press, settle, show,
  sizeChat, sizeSplit,
  target, undo, undoable, undoes, use, WINDOW_BESIDE, type Area, type Pair, type PairTarget,
} from './pair';
import { MIN_TILE } from './tree';

const P = 'fedcba9876543210fedcba98', C = '0123456789abcdef01234567';
const page = (path: string, port = 3000): Tile => ({ project: P, computer: C, protocol: 'http', port, ...(path === '/' ? {} : { path }) });
const at = (path: string, port = 3000): PairTarget => target(page(path, port), `https://x.example:${port}${path}`);
/** `use` by a name a lint rule does not take for React's. */
const went = use;
const WIDE: Area = { w: 1200, h: 800 };
const PHONE: Area = { w: 390, h: 700 };
const must = (r: ReturnType<typeof press>): Pair => { if (r.k === 'refused') throw new Error('refused ' + r.why); return r.pair; };
const open = (p: Pair, t: PairTarget, a: Area = WIDE) => must(press(p, t, a));
const paths = (p: Pair) => order(p).map((id) => { const x = p.wins[id]!.tile; return 'path' in x ? x.path ?? '/' : '/'; });

describe('a press', () => {
  it('opens one window; the next one takes its place; ten links leave one window', () => {
    let p = emptyPair;
    for (let i = 1; i <= 10; i++) p = open(p, at(`/orders/${i}`));
    expect(paths(p)).toEqual(['/orders/10']);
  });

  it('the same address only comes to the front: nothing is loaded again', () => {
    let p = use(open(emptyPair, at('/a')), 'w1');
    p = open(p, at('/b'));
    const again = press(p, at('/a'), WIDE);
    expect(again).toMatchObject({ k: 'front', id: 'w1' });
    if (again.k !== 'front') throw new Error();
    expect(again.pair.wins).toBe(p.wins);
    expect(again.pair.tree).toBe(p.tree);
    expect(again.pair.front).toBe('w1');
  });

  it('/orders/12 is not /orders/13, one port is not the other, a query is part of the address', () => {
    const p = use(open(emptyPair, at('/orders/12')), 'w1');
    expect(press(p, at('/orders/13'), WIDE).k).toBe('opened');
    expect(press(p, at('/orders/12', 3001), WIDE).k).toBe('opened');
    expect(press(p, target({ ...(page('/orders/12') as object), page: '/orders/12?x=1' } as Tile, 'x'), WIDE).k).toBe('opened');
    expect(press(p, at('/orders/12'), WIDE).k).toBe('front');
  });

  it('a window that was used or kept stays: the next address splits once', () => {
    for (const hold of [use, keep]) {
      const one = hold(open(emptyPair, at('/a')), 'w1');
      const two = press(one, at('/b'), WIDE);
      expect(two).toMatchObject({ k: 'opened', how: 'split' });
      if (two.k !== 'opened') throw new Error();
      expect(paths(two.pair)).toEqual(['/a', '/b']);
      // The third takes the loose one's place, not a third of the room.
      expect(paths(open(two.pair, at('/c')))).toEqual(['/a', '/c']);
    }
  });

  it('is refused in words when there is no room or eight windows stand, and changes nothing', () => {
    let p = emptyPair;
    for (let i = 1; i <= MAX_WINDOWS; i++) p = use(open(p, at(`/${i}`), { w: 3000, h: 2000 }), `w${i}`);
    expect(order(p)).toHaveLength(MAX_SLOTS - 1);
    expect(press(p, at('/more'), { w: 3000, h: 2000 })).toEqual({ k: 'refused', why: 'full' });
    let q = use(open(emptyPair, at('/a'), { w: 830, h: 300 }), 'w1');
    q = { ...q };
    expect(press(q, at('/b'), { w: 830, h: 300 })).toEqual({ k: 'refused', why: 'room' });
    // On a phone one window shows at a time, so room is no question.
    expect(press(q, at('/b'), PHONE).k).toBe('opened');
  });
});

describe('Undo', () => {
  it('takes back what one press did: the window goes, or the one before comes back in its place', () => {
    const a = open(emptyPair, at('/a'));
    const b = open(a, at('/b'));
    const back = undo(b);
    expect(paths(back)).toEqual(['/a']);
    expect(back.wins).toEqual(a.wins);
    // Nothing older: the press before that one stands.
    expect(undoable(back)).toBe(false);
    expect(undo(back)).toBe(back);
    expect(order(undo(a))).toEqual([]);
  });

  it('a press that brought an open window to the front is what it takes back, not an older press', () => {
    let p = went(open(emptyPair, at('/a')), 'w1');
    p = open(open(p, at('/b')), at('/c'));
    const again = open(p, at('/a'));
    expect(again.front).toBe('w1');
    expect(undoes(again)).toEqual({ id: 'w1', opened: false, moved: false });
    const back = undo(again);
    expect(paths(back)).toEqual(['/a', '/c']);
    expect(back.front).toBe('w3');
    expect(undoable(back)).toBe(false);
  });

  it('a press that changed nothing leaves what the last one did', () => {
    const p = open(emptyPair, at('/a'));
    expect(open(p, at('/a'))).toBe(p);
    expect(undoes(p)).toEqual({ id: 'w1', opened: true, moved: false });
  });

  it('a press from another place brought the chat here too: that is all it did where the window stood already', () => {
    const p = open(emptyPair, at('/a'));
    const again = press(p, at('/a'), WIDE, true);
    if (again.k !== 'front') throw new Error();
    expect(undoes(again.pair)).toEqual({ id: 'w1', opened: false, moved: true });
    expect(paths(undo(again.pair))).toEqual(['/a']);
    expect(undoes(must(press(emptyPair, at('/a'), WIDE, true)))).toEqual({ id: 'w1', opened: true, moved: true });
  });

  it('never takes away a window that was used or kept since', () => {
    const a = open(emptyPair, at('/a'));
    expect(undoable(a)).toBe(true);
    expect(undoable(use(a, 'w1'))).toBe(false);
    expect(undo(use(a, 'w1'))).toEqual(use(a, 'w1'));
    expect(undoable(keep(a, 'w1'))).toBe(false);
    // Going into another window is no reason to lose it.
    const two = open(went(a, 'w1'), at('/b'));
    expect(undoable(went(two, 'w1'))).toBe(true);
  });

  it('never brings back a window the person closed since, and ends when its own window is closed', () => {
    let p = use(open(emptyPair, at('/a')), 'w1');
    p = open(p, at('/b'));
    p = open(p, at('/c'));
    expect(undoable(close(p, 'w3'))).toBe(false);
    p = undo(close(p, 'w1'));
    expect(paths(p)).toEqual(['/b']);
  });

  it('a window brought to the front by the person\'s own hand ends the undo of a press that only did that', () => {
    let p = went(open(emptyPair, at('/a')), 'w1');
    p = open(open(p, at('/b')), at('/a'));
    expect(undoable(show(p, 'w2'))).toBe(false);
    // What a press opened can still be taken back then.
    const q = open(went(open(emptyPair, at('/a')), 'w1'), at('/b'));
    expect(paths(undo(show(q, 'w1')))).toEqual(['/a']);
    expect(undo(show(q, 'w1')).front).toBe('w1');
  });

  it('after a split the other windows have their room again', () => {
    const one = use(open(emptyPair, at('/a')), 'w1');
    const two = open(one, at('/b'));
    expect(place(undo(two), WIDE)).toEqual(place(one, WIDE));
  });
});

describe('where things stand', () => {
  it('the chat keeps its place and at least its reading width beside any number of windows', () => {
    let p = open(emptyPair, at('/a'), WIDE);
    const chat = place(p, WIDE).chat;
    expect(chat.width).toBeGreaterThanOrEqual(CHAT_READ);
    p = use(p, 'w1');
    p = open(p, at('/b'));
    expect(place(p, WIDE).chat).toEqual(chat);
    expect(place(p, WIDE).mode).toBe('side');
  });

  it('a narrow place shows one at a time: the pressed window, and the chat again when asked', () => {
    const p = open(emptyPair, at('/a'), PHONE);
    expect(place(p, PHONE)).toMatchObject({ mode: 'one', shown: ['w1'] });
    expect(place(show(p, CHAT), PHONE)).toMatchObject({ mode: 'one', shown: [CHAT] });
    expect(place(p, { w: chatWidth(1200) + MIN_TILE.w - 60, h: 800 }).mode).toBe('one');
  });

  it('windows opened on a phone that do not fit side by side later: the chat and the front one', () => {
    let p = emptyPair;
    for (let i = 1; i <= 7; i++) p = use(open(p, at(`/${i}`), PHONE), `w${i}`);
    const now = place(p, { w: 900, h: 420 });
    expect(now.mode).toBe('stack');
    expect(now.shown).toEqual([CHAT, 'w7']);
    expect(place(show(p, 'w2'), { w: 900, h: 420 }).shown).toEqual([CHAT, 'w2']);
  });

  it('with no window the chat stands where it will stand, and the room beside it is named', () => {
    const none = place(emptyPair, WIDE);
    expect(none).toMatchObject({ mode: 'side', shown: [CHAT] });
    expect(none.chat).toEqual(place(open(emptyPair, at('/a')), WIDE).chat);
    expect(none.free).toEqual(place(open(emptyPair, at('/a')), WIDE).wins.w1);
    expect(place(emptyPair, PHONE)).toMatchObject({ mode: 'one', shown: [CHAT], free: null });
  });

  it('closing the front window brings the one before it, else the chat', () => {
    let p = use(open(emptyPair, at('/a')), 'w1');
    p = open(p, at('/b'));
    expect(p.front).toBe('w2');
    p = close(p, 'w2');
    expect(p.front).toBe('w1');
    p = close(p, 'w1');
    expect(p).toMatchObject({ front: CHAT, wins: {} });
  });
});

describe('the lines a person moves', () => {
  const two = () => open(went(open(emptyPair, at('/a')), 'w1'), at('/b'));

  it('the chat keeps the width the person gave it, through presses, Undo and closing; null sets it back', () => {
    let p = sizeChat(open(emptyPair, at('/a')), 420);
    expect(place(p, WIDE).chat.width).toBe(420);
    p = open(use(p, 'w1'), at('/b'));
    expect(place(p, WIDE).chat.width).toBe(420);
    p = close(undo(p), 'w1');
    expect(order(p)).toEqual([]);
    expect(place(open(p, at('/c')), WIDE).chat.width).toBe(420);
    expect(place(sizeChat(p, null), WIDE).chat.width).toBe(chatWidth(WIDE.w));
    // Narrower than a person can make it, and wider than leaves a window its place.
    expect(place(sizeChat(p, 10), WIDE).chat.width).toBe(CHAT_LEAST);
    expect(place(sizeChat(p, 9999), WIDE).chat.width).toBe(WIDE.w - WINDOW_BESIDE);
  });

  it('the range ends where the narrowest window has its least width, and starts at the least of the chat', () => {
    expect(chatRange(two(), WIDE)).toEqual({ min: CHAT_LEAST, max: WIDE.w - WINDOW_BESIDE, def: chatWidth(WIDE.w) });
    expect(chatRange(emptyPair, WIDE).max).toBe(WIDE.w - WINDOW_BESIDE);
    // Two side by side: both need their least width.
    const wide = { w: 1600, h: 300 };
    const p = open(use(open(emptyPair, at('/a'), wide), 'w1'), at('/b'), wide), r = chatRange(p, wide);
    expect(place(sizeChat(p, r.max), wide).mode).toBe('side');
    expect(place(sizeChat(p, r.max + 6), wide).mode).toBe('stack');
    // Opened beside a narrow chat, more windows than its own width leaves room for: back is as near as they allow.
    let q = sizeChat(emptyPair, CHAT_LEAST);
    for (const path of ['/a', '/b', '/c', '/d']) q = use(open(q, at(path), wide), `w${q.n + 1}`);
    const near = chatRange(q, wide);
    expect(near.def).toBe(near.max);
    expect(near.def).toBeLessThan(chatWidth(wide.w));
    expect(place(sizeChat(q, near.def), wide).mode).toBe('side');
  });

  it('a line between two windows stands between their boxes, moves, stops at the least size, and goes back to even', () => {
    const p = two(), [bar, ...more] = bars(p, WIDE);
    expect(more).toEqual([]);
    const was = place(p, WIDE).wins;
    expect(bar!.dir).toBe('col');
    expect(bar!.box.top).toBeGreaterThanOrEqual(was.w1!.top + was.w1!.height);
    expect(bar!.box.top + bar!.box.height).toBeLessThanOrEqual(was.w2!.top);
    expect(bar!.box.left).toBeGreaterThanOrEqual(place(p, WIDE).chat.width);
    const low = sizeSplit(p, [], 0.7, WIDE);
    expect(place(low, WIDE).wins.w1!.height).toBeGreaterThan(was.w1!.height);
    const end = sizeSplit(p, [], 0.999, WIDE);
    expect(place(end, WIDE).wins.w2!.height).toBeGreaterThanOrEqual(MIN_TILE.h);
    expect(place(end, WIDE).wins.w2!.height).toBeLessThan(MIN_TILE.h + 1);
    expect(place(evenSplit(end, [], WIDE), WIDE)).toEqual(place(p, WIDE));
    // Side by side: the same along the other direction.
    const wide = { w: 2400, h: 600 };
    const q = open(use(open(emptyPair, at('/a'), wide), 'w1'), at('/b'), wide);
    expect(bars(q, wide)[0]!.dir).toBe('row');
    expect(place(sizeSplit(q, [], 0.0001, wide), wide).wins.w1!.width).toBeGreaterThanOrEqual(MIN_TILE.w);
  });

  it('there is none where one thing shows at a time', () => {
    expect(bars(two(), PHONE)).toEqual([]);
    expect(sizeSplit(two(), [], 0.7, PHONE)).toEqual(two());
  });
});

describe('a path nobody looked at yet', () => {
  const files = (path: string, view = 'editor'): Tile => ({ project: P, computer: C, program: 'files', session: 1, view, params: { path } });
  const ask = (path: string): PairTarget => askTarget(files(path), 'https://files.example/', path);
  const file = (path: string, view?: string): PairTarget => target(files(path, view), `https://files.example${path}`);

  it('has its window at once; what it is there comes into the same window, and the same press finds it again', () => {
    const p = open(emptyPair, ask('~/shop/a.md'));
    expect(p.wins.w1).toMatchObject({ ask: '~/shop/a.md', state: 'loose' });
    expect(press(p, ask('~/shop/a.md'), WIDE).k).toBe('front');
    const q = settle(p, 'w1', file('/home/ada/shop/a.md'));
    expect(q.wins.w1).toMatchObject({ key: file('/home/ada/shop/a.md').key, state: 'loose' });
    expect(q.wins.w1!.ask).toBeUndefined();
    expect(press(q, ask('~/shop/a.md'), WIDE)).toMatchObject({ k: 'front', id: 'w1' });
    expect(press(q, file('/home/ada/shop/a.md'), WIDE)).toMatchObject({ k: 'front', id: 'w1' });
    // It asks no more: a late answer changes nothing.
    expect(settle(q, 'w1', file('/other'))).toBe(q);
    expect(settle(p, 'w9', file('/other'))).toBe(p);
    expect(order(undo(q))).toEqual([]);
  });

  it('that names what a window shows already ends in that window', () => {
    const one = use(open(emptyPair, file('/home/ada/a.md')), 'w1');
    const p = open(one, ask('~/a.md'));
    expect(p.front).toBe('w2');
    const q = settle(p, 'w2', file('/home/ada/a.md'));
    expect(order(q)).toEqual(['w1']);
    expect(q.front).toBe('w1');
    expect(q.wins.w1).toBe(one.wins.w1);
    // It had the front already, so in the end the press did nothing.
    expect(undoable(q)).toBe(false);
    // The window the asking one took the place of was in nobody's way: it is back, and all the press did is bring the other to the front.
    const two = open(open(one, at('/b')), ask('~/a.md'));
    const back = settle(two, 'w3', file('/home/ada/a.md'));
    expect(order(back)).toEqual(['w1', 'w2']);
    expect(back.front).toBe('w1');
    expect(undoes(back)).toEqual({ id: 'w1', opened: false, moved: false });
    expect(undo(back).front).toBe('w2');
  });

  it('that is not there asks for its folder in the same window; the file pressed again is asked for again', () => {
    const p = settle(open(emptyPair, ask('/home/ada/gone.md')), 'w1', ask('/home/ada'));
    expect(p.wins.w1).toMatchObject({ ask: '/home/ada', id: 'w1' });
    const q = settle(p, 'w1', file('/home/ada', 'folder'));
    expect(press(q, ask('/home/ada/gone.md'), WIDE).k).toBe('opened');
  });
});

describe('a window made big', () => {
  const two = () => open(went(open(emptyPair, at('/a')), 'w1'), at('/b'));

  it('has the whole place alone; the others and the chat keep their boxes, and come back as they were', () => {
    const p = two(), big = enlarge(p, 'w1');
    const now = place(big, WIDE), was = place(p, WIDE);
    expect(now).toMatchObject({ mode: 'one', shown: ['w1'], chat: was.chat });
    expect(now.wins.w1).toEqual({ left: 0, top: 0, width: WIDE.w, height: WIDE.h });
    expect(now.wins.w2).toEqual(was.wins.w2);
    expect(bars(big, WIDE)).toEqual([]);
    expect(big.wins).toBe(p.wins);
    expect(place(enlarge(big, null), WIDE)).toEqual(was);
    expect(place(show(big, CHAT), WIDE)).toEqual(was);
    // The other one from the list of windows is big then too.
    expect(place(show(big, 'w2'), WIDE).shown).toEqual(['w2']);
    expect(enlarge(p, 'w9')).toBe(p);
  });

  it('is small again when it is closed, taken back, or when the chat opens something', () => {
    const big = enlarge(two(), 'w2');
    expect(close(big, 'w2').big).toBeNull();
    expect(undo(big).big).toBeNull();
    expect(open(big, at('/c')).big).toBeNull();
    expect(open(big, at('/a')).big).toBeNull();
    // Another one closed meanwhile changes nothing for it.
    expect(place(close(big, 'w1'), WIDE).shown).toEqual(['w2']);
  });
});

it('a Bot\'s page keeps its own width: one thing at a time where that leaves no room for a window', () => {
  const p = open({ ...emptyPair, size: BOT_SIZE }, at('/a'));
  expect(place(p, WIDE).chat.width).toBe(BOT_SIZE.read);
  expect(place(p, { w: BOT_SIZE.read + WINDOW_BESIDE - 1, h: 800 }).mode).toBe('one');
  expect(place(sizeChat(p, 100), WIDE).chat.width).toBe(BOT_SIZE.least);
  expect(chatRange(p, WIDE)).toEqual({ min: BOT_SIZE.least, max: WIDE.w - WINDOW_BESIDE, def: BOT_SIZE.read });
});

// ---- properties ----

/** mulberry32: a small seeded source, so a failed run can be run again. */
function source(seed: number): () => number {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const SIZES: readonly Area[] = [WIDE, PHONE, { w: 1040, h: 700 }, { w: 880, h: 500 }, { w: 2400, h: 1300 }, { w: 600, h: 900 }];
const counts = (p: Pair) => ({ loose: order(p).filter((id) => p.wins[id]!.state === 'loose').length, n: order(p).length });
const strip = (p: Pair) => ({ tree: p.tree, wins: p.wins, front: p.front });

/** Half a million checks: each is compared here, and only one that fails goes through Vitest's own, for its words. */
const quick = (got: unknown, say: string) => {
  const not = (ok: boolean, f: () => void): void => { if (!ok) f(); };
  return {
    toBe: (want: unknown) => not(Object.is(got, want), () => expect(got, say).toBe(want)),
    toEqual: (want: unknown) => not(JSON.stringify(got) === JSON.stringify(want), () => expect(got, say).toEqual(want)),
    toHaveLength: (n: number) => not((got as ArrayLike<unknown>).length === n, () => expect(got, say).toHaveLength(n)),
    toBeLessThanOrEqual: (n: number) => not((got as number) <= n, () => expect(got, say).toBeLessThanOrEqual(n)),
    toBeGreaterThanOrEqual: (n: number) => not((got as number) >= n, () => expect(got, say).toBeGreaterThanOrEqual(n)),
  };
};

describe('properties, over 400 random runs of 40 acts', () => {
  const expect = quick;
  it('hold after every act', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const r = source(seed);
      const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)] as T;
      const none: Pair = { ...emptyPair, size: seed % 2 ? CHAT_SIZE : BOT_SIZE };
      let p = none;
      let area = pick(SIZES);
      for (let i = 0; i < 40; i++) {
        const say = `seed ${seed}, act ${i}`;
        const before = p, wasIds = order(p);
        const act = r();
        if (act < 0.55) {
          const t = at(`/${Math.floor(r() * 12)}`, 3000 + Math.floor(r() * 2));
          const res = press(p, t, area);
          if (res.k === 'refused') {
            // A refusal has a reason that is true.
            if (res.why === 'full') expect(wasIds, say).toHaveLength(MAX_WINDOWS);
            else expect(isSide(area, p.size), say).toBe(true);
            continue;
          }
          p = res.pair;
          const ids = order(p);
          expect(p.wins[res.id]?.key, say).toBe(t.key);
          expect(p.front, say).toBe(res.id);
          // A press never takes a used or kept window away, and never touches one.
          for (const id of wasIds) if (before.wins[id]!.state !== 'loose') expect(p.wins[id], say).toBe(before.wins[id]);
          // At most one split, and only when no loose window could be taken.
          expect(ids.length - wasIds.length, say).toBeLessThanOrEqual(1);
          if (res.k === 'opened') {
            expect(ids.length, say).toBe(wasIds.length + (res.how === 'replaced' ? 0 : 1));
            expect(res.how === 'replaced', say).toBe(wasIds.some((id) => before.wins[id]!.state === 'loose'));
          } else expect(ids, say).toEqual(wasIds);
          // One Undo takes back exactly what this press did, and nothing older. A press that did nothing leaves the one before it.
          if (res.k === 'front' && before.front === res.id) expect(undoes(p), say).toEqual(undoes(before));
          else {
            expect(strip(undo(p)), say).toEqual(strip(before));
            expect(undoable(undo(p)), say).toBe(false);
          }
        } else if (act < 0.67 && wasIds.length) p = use(p, pick(wasIds));
        else if (act < 0.75 && wasIds.length) p = keep(p, pick(wasIds));
        else if (act < 0.83 && wasIds.length) { const id = pick(wasIds); p = close(p, id); expect(order(p), say).toEqual(wasIds.filter((x) => x !== id)); }
        else if (act < 0.92) {
          p = undo(p);
          for (const id of wasIds) if (before.wins[id]!.state !== 'loose') expect(p.wins[id], say).toBe(before.wins[id]);
          // What comes back is the one window the last press replaced, never one that was closed.
          for (const id of order(p)) if (!wasIds.includes(id)) expect(p.wins[id], say).toBe(before.last?.replaced);
          expect(undoable(p), say).toBe(false);
        } else if (act < 0.93) p = show(p, pick([CHAT, ...wasIds]));
        else if (act < 0.94) {
          p = enlarge(p, r() < 0.3 ? null : pick([...wasIds, 'w0']));
          expect(p.wins, say).toBe(before.wins);
          expect(p.tree, say).toBe(before.tree);
        } else if (act < 0.96) {
          if (!isSide(area, p.size) || p.big !== null) continue;
          // The line beside the chat, anywhere in its range: what stood side by side still does.
          const was = place(p, area).mode, range = chatRange(p, area);
          expect(range.min <= range.def && range.def <= range.max, say).toBe(true);
          p = r() < 0.1 ? sizeChat(p, null) : sizeChat(p, r() < 0.2 ? range.def : range.min + r() * (range.max - range.min));
          if (p.chatW !== null && was !== 'stack') expect(place(p, area).mode, say).toBe(was);
        } else if (act < 0.98) {
          // A line between windows, thrown anywhere: every window keeps its least size, the chat its place.
          const lines = bars(p, area);
          if (lines.length) { const d = pick(lines); p = r() < 0.2 ? evenSplit(p, d.path, area) : sizeSplit(p, d.path, r() * 1.4 - 0.2, area); expect(place(p, area).mode, say).toBe('side'); }
          expect(order(p), say).toEqual(wasIds);
          expect(p.wins, say).toBe(before.wins);
        } else area = pick(SIZES);

        // Always true.
        const { loose, n } = counts(p);
        expect(loose, say).toBeLessThanOrEqual(1);
        expect(n, say).toBeLessThanOrEqual(MAX_WINDOWS);
        expect(new Set(order(p)).size, say).toBe(n);
        expect(Object.keys(p.wins).sort(), say).toEqual([...order(p)].sort());
        expect(new Set(order(p).map((id) => p.wins[id]!.key)).size, say).toBe(n);
        expect(p.front === CHAT || p.wins[p.front] !== undefined, say).toBe(true);
        expect(p.big === null || p.front === p.big, say).toBe(true);
        // What Undo names is there, and a used or kept window is never what it would take away.
        const u = undoes(p);
        if (u) expect(p.wins[u.id] !== undefined && (!u.opened || p.wins[u.id]!.state === 'loose'), say).toBe(true);
        for (const a of SIZES) {
          const at2 = place(p, a);
          // Nothing a person does with windows moves the chat: its width is their own, or the place's.
          expect(at2.chat, say).toEqual(place({ ...none, chatW: p.chatW }, a).chat);
          if (p.chatW === null) expect(at2.chat, say).toEqual(place(none, a).chat);
          if (at2.mode === 'one') expect(at2.shown, say).toHaveLength(1);
          else {
            expect(at2.shown[0], say).toBe(CHAT);
            expect(at2.chat.width, say).toBeGreaterThanOrEqual(p.chatW === null ? p.size.read : p.size.least);
            for (const id of at2.shown.slice(1)) {
              const b = at2.wins[id]!;
              expect(b.width, say).toBeGreaterThanOrEqual(MIN_TILE.w - 0.01);
              expect(b.height, say).toBeGreaterThanOrEqual(MIN_TILE.h - 0.01);
              expect(b.left, say).toBeGreaterThanOrEqual(at2.chat.left + at2.chat.width);
              expect(b.left + b.width, say).toBeLessThanOrEqual(a.w);
              expect(b.top + b.height, say).toBeLessThanOrEqual(a.h);
            }
          }
        }
      }
    }
  }, 60_000);
});
