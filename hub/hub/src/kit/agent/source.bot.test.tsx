// The Bot's conversation source (kit/agent/source.bot.ts). Read-only (no send, isActive false, every write
// refused), never a gate (the Bots page's pinned card is the one card), the live reply only from the session the Bot view names
// NOW (a reset that names another session shows nothing of the old one, not even for one render), and the session stream held
// at rank 'bot', the lowest: under pressure it is the first one closed.
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RANKS, type Rank } from '../../core/stream-budget';
import { boot } from '../../core/test/env';
import { provideConversations, type ConversationProvider, type ShownComputer } from './conversations';
import { streamingText, tailOf, useBotSource, type BotFeed, type BotHome, type BotSource } from './source.bot';
import { isActive, type ConversationSource, type ConvBlock, type ConvRef, type ConvSnapshot, type GateEntry, type WatchRank } from './source';

// WatchRank passes straight to the budget's Rank (ask/registry.ts): a rank the budget does not know must not compile.
type Fits<A, B> = [A] extends [B] ? true : false;
const watchRankFits: Fits<WatchRank, Rank> = true;

const AT: ShownComputer = { project: 'p1', id: 'c0a7150000000000000000a1', name: 'atlas' };
const HOME: BotHome = { computer: 'atlas.00a1', realm: 'global', at: AT };

const reply = (text: string, streaming = true): ConvBlock => ({ k: 'reply', key: `r-${text}`, text, streaming, final: !streaming, cost: null, at: null });
const gate = { key: 'g', ref: { id: 'g1', generation: 1 }, gate: { kind: 'question' }, helper: false, addressing: false, held: null, decision: null } as unknown as GateEntry;

interface Fake { ref: ConvRef; source: ConversationSource; release: ReturnType<typeof vi.fn>; watch: ReturnType<typeof vi.fn>; set(blocks: ConvBlock[], gates?: GateEntry[]): void }
function fakeProvider() {
  const opened: Fake[] = [];
  const p: ConversationProvider = {
    open(_account, ref) {
      let snap = { facts: {}, title: null, blocks: [], gates: [] } as unknown as ConvSnapshot;
      const subs = new Set<() => void>();
      const watch = vi.fn();
      const source = {
        kind: 'session',
        ref,
        snapshot: () => snap,
        subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
        watch,
        can: () => ({ ok: false, reason: 'read_only' }),
      } as unknown as ConversationSource;
      const release = vi.fn();
      const f: Fake = {
        ref, source, release, watch,
        set(blocks, gates = []) { snap = { ...snap, blocks, gates }; for (const s of [...subs]) s(); },
      };
      opened.push(f);
      return { source, release };
    },
  };
  return { p, opened };
}

let seen: BotSource<string>[] = [];
function Probe({ feed, home = HOME }: { feed: BotFeed<string>; home?: BotHome | null }) {
  seen.push(useBotSource('chief', feed, home));
  return null;
}
const feed = (sid: string | null, page = 'page-1', turnId: string | null = null, mark = -1, onReplyEnd?: () => void): BotFeed<string> => ({ page, sid, turnId, mark, replies: Array.from({ length: Math.max(0, mark) }, (_, i) => i + 1), ...(onReplyEnd ? { onReplyEnd } : {}) });

beforeEach(() => { boot(); seen = []; });
afterEach(() => { cleanup(); provideConversations(null); });

describe('the live reply', () => {
  it('is the last block only while it is a reply still streaming', () => {
    const snap = (blocks: ConvBlock[]) => ({ blocks }) as unknown as ConvSnapshot;
    expect(streamingText(snap([reply('so far')]))).toBe('so far');
    expect(streamingText(snap([reply('done', false)]))).toBeNull();
    expect(streamingText(snap([reply('so far'), { k: 'line', key: 'l', text: 'x', tone: 'muted' }]))).toBeNull();
    expect(streamingText(snap([reply('')]))).toBeNull();
    expect(streamingText(null)).toBeNull();
  });
  it('comes only from a source on the session the Bot names now', () => {
    const src = { ref: { computer: 'atlas.00a1', realm: 'global', sid: 'old' } } as unknown as ConversationSource;
    const snap = { blocks: [reply('old text')] } as unknown as ConvSnapshot;
    expect(tailOf('new', src, snap)).toBeNull();
    expect(tailOf('old', src, snap)).toEqual({ sid: 'old', key: 'r-old text', text: 'old text', done: false, writing: true });
    expect(tailOf(null, src, snap)).toBeNull();
    expect(tailOf('old', null, snap)).toBeNull();
  });
});

describe('useBotSource', () => {
  it('holds the session the view names, at rank bot (the first stream closed under pressure), and shows its reply as it streams', () => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const ends = vi.fn();
    const r = render(<Probe feed={feed('s1', 'page-1', null, 4, ends)} />);
    expect(opened).toHaveLength(1);
    expect(opened[0]!.ref).toEqual({ computer: 'atlas.00a1', realm: 'global', sid: 's1' });
    expect(opened[0]!.watch).toHaveBeenCalledWith('stream', 'bot');
    // Of the budget's ranks only a folder's changes come after 'bot': every other stream outranks it and cuts it first.
    expect(RANKS.slice(-2)).toEqual(['bot', 'folder']);
    expect(RANKS.indexOf('bot')).toBeGreaterThan(RANKS.indexOf('visible'));
    expect(seen.at(-1)!.tail()).toBeNull();
    act(() => opened[0]!.set([{ ...reply('Checking the orders'), key: 'r1' }]));
    expect(seen.at(-1)!.tail()).toEqual({ sid: 's1', key: 'r1', text: 'Checking the orders', done: false, writing: true });
    // It ends: the finished text stays (no blink) and the host is asked to read its log now, once.
    act(() => opened[0]!.set([{ ...reply('Checking the orders. Done.', false), key: 'r1' }]));
    expect(seen.at(-1)!.tail()).toEqual({ sid: 's1', key: 'r1', text: 'Checking the orders. Done.', done: true, writing: false });
    expect(ends).toHaveBeenCalledTimes(1);
    r.rerender(<Probe feed={feed('s1', 'page-1', null, 4, ends)} />);
    expect(seen.at(-1)!.tail()?.done).toBe(true);
    // Its row arrives (the log's newest reply row moves past the one it started at): it leaves in that same render.
    seen = [];
    r.rerender(<Probe feed={feed('s1', 'page-2', null, 5, ends)} />);
    expect(seen.every((s) => s.tail() === null)).toBe(true);
    expect(ends).toHaveBeenCalledTimes(1);
  });

  it('a reply already finished when the source opened is never drawn (the log has it); only a reply seen streaming is kept', () => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const ends = vi.fn();
    render(<Probe feed={feed('s1', 'page-1', null, 4, ends)} />);
    act(() => opened[0]!.set([reply('Old answer', false)]));
    expect(seen.at(-1)!.tail()).toBeNull();
    expect(ends).not.toHaveBeenCalled();
  });

  it('a reset (the view names another session) lets the old one go and shows none of its text, not even for one render', () => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const r = render(<Probe feed={feed('s1')} />);
    act(() => opened[0]!.set([reply('old session text')]));
    expect(seen.at(-1)!.tail()?.text).toBe('old session text');
    seen = [];
    r.rerender(<Probe feed={feed('s2')} />);
    expect(opened[0]!.release).toHaveBeenCalledTimes(1);
    expect(opened.at(-1)!.ref.sid).toBe('s2');
    expect(seen.map((s) => s.tail())).not.toContainEqual(expect.objectContaining({ sid: 's1' }));
    // The old source still writing changes nothing here.
    act(() => opened[0]!.set([reply('old session text, more')]));
    expect(seen.at(-1)!.tail()).toBeNull();
    act(() => opened.at(-1)!.set([reply('new session text')]));
    expect(seen.at(-1)!.tail()).toMatchObject({ sid: 's2', text: 'new session text', done: false });
  });

  it('no session named, the computer not known, or off the tab: nothing is held and no text shows', () => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const r = render(<Probe feed={feed(null)} />);
    r.rerender(<Probe feed={feed('s1')} home={null} />);
    expect(opened).toHaveLength(0);
    expect(seen.at(-1)!.tail()).toBeNull();
  });

  it('its row arriving first hides the reply even while the session still reads streaming (a closed or reconnecting stream)', () => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const r = render(<Probe feed={feed('s1', 'page-1', null, 4)} />);
    act(() => opened[0]!.set([{ ...reply('Checking the orders'), key: 'r1' }]));
    expect(seen.at(-1)!.tail()?.text).toBe('Checking the orders');
    seen = [];
    r.rerender(<Probe feed={feed('s1', 'page-2', null, 5)} />);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((s) => s.tail() === null)).toBe(true);
    // A later reply of the same session still shows: it starts at the mark the log has then.
    act(() => opened[0]!.set([{ ...reply('Next answer'), key: 'r2' }]));
    expect(seen.at(-1)!.tail()).toMatchObject({ key: 'r2', text: 'Next answer' });
  });

  it.each([['kept', 4], ['the first of its log', -1]] as const)('the conversation cleared in the same session: the last reply (%s) does not come back, and the next one leaves when its row comes', (_, before) => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const log = (page: string, replies: number[]): BotFeed<string> => ({ page, sid: 's1', turnId: null, mark: Math.max(-1, ...replies), replies });
    const old = before < 0 ? [] : [before];
    const r = render(<Probe feed={log('page-1', old)} />);
    act(() => opened[0]!.set([{ ...reply('The old answer'), key: 'r1' }]));
    act(() => opened[0]!.set([{ ...reply('The old answer', false), key: 'r1' }]));
    r.rerender(<Probe feed={log('page-2', [...old, 5])} />);
    expect(seen.at(-1)!.tail()).toBeNull();
    // Cleared: the log is empty, the session is the same one.
    seen = [];
    r.rerender(<Probe feed={log('page-3', [])} />);
    expect(seen.every((s) => s.tail() === null)).toBe(true);
    for (const [key, text, rows] of [['r2', 'You bought a rose', [9]], ['r3', 'And a rake', [9, 12]]] as const) {
      act(() => opened[0]!.set([{ ...reply(text), key }]));
      expect(seen.at(-1)!.tail()).toMatchObject({ key, text });
      act(() => opened[0]!.set([{ ...reply(text, false), key }]));
      expect(seen.at(-1)!.tail()).toMatchObject({ key, text, done: true });
      r.rerender(<Probe feed={log(`page-${key}`, [...rows])} />);
      expect(seen.at(-1)!.tail()).toBeNull();
    }
  });

  it("a reply that starts before the last one's row is in: that row neither hides it nor stands for its end", () => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const ends = vi.fn();
    const r = render(<Probe feed={feed('s1', 'page-1', null, 4, ends)} />);
    act(() => opened[0]!.set([{ ...reply('First'), key: 'r1' }]));
    act(() => opened[0]!.set([{ ...reply('First', false), key: 'r1' }]));
    expect(ends).toHaveBeenCalledTimes(1);
    act(() => opened[0]!.set([{ ...reply('First', false), key: 'r1' }, { ...reply('Second'), key: 'r2' }]));
    r.rerender(<Probe feed={feed('s1', 'page-2', null, 5, ends)} />);
    expect(seen.at(-1)!.tail()).toMatchObject({ key: 'r2', text: 'Second', writing: true });
    expect(ends).toHaveBeenCalledTimes(1);
    act(() => opened[0]!.set([{ ...reply('Second, done', false), key: 'r2' }]));
    expect(ends).toHaveBeenCalledTimes(2);
    r.rerender(<Probe feed={feed('s1', 'page-3', null, 6, ends)} />);
    expect(seen.at(-1)!.tail()).toBeNull();
    expect(ends).toHaveBeenCalledTimes(2);
  });

  it.each(['paused', 'ended'] as const)("the last one's row coming while this one is %s does not hide it; both rows at once do", (how) => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const r = render(<Probe feed={feed('s1', 'page-1', null, 4)} />);
    act(() => opened[0]!.set([{ ...reply('First'), key: 'r1' }]));
    act(() => opened[0]!.set([{ ...reply('First', false), key: 'r1' }, { ...reply('Second'), key: 'r2' }]));
    act(() => opened[0]!.set([{ ...reply('Second', false), key: 'r2', ...(how === 'paused' ? { unfinished: true } : {}) } as ConvBlock]));
    r.rerender(<Probe feed={feed('s1', 'page-2', null, 5)} />);
    expect(seen.at(-1)!.tail()).toMatchObject({ key: 'r2', text: 'Second' });
    r.rerender(<Probe feed={feed('s1', 'page-3', null, 6)} />);
    expect(seen.at(-1)!.tail()).toBeNull();
    // From the start again, both rows in one answer.
    act(() => opened[0]!.set([{ ...reply('Third'), key: 'r3' }]));
    act(() => opened[0]!.set([{ ...reply('Third', false), key: 'r3' }, { ...reply('Fourth'), key: 'r4' }]));
    expect(seen.at(-1)!.tail()).toMatchObject({ key: 'r4' });
    r.rerender(<Probe feed={feed('s1', 'page-4', null, 8)} />);
    expect(seen.at(-1)!.tail()).toBeNull();
  });

  // A failed turn's words, or an unconfirmed stop's, never become a reply row (the runtime logs a system row instead); an
  // interrupted turn's go into the row of the turn that continues it.
  it.each([
    ['failed', 'provider_timeout', 'end0'],
    ['failed', '', 'o0'],
    ['cancelled', 'transport_dropped', 'end0'],
    ['interrupted', '', 'o0'],
  ])('after a reply whose turn ended %s (%s) and gets no row, the next replies each leave with their own row', (state, code, key) => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const end = { k: 'line', key, text: 'It ended', tone: 'bad', end: { state, code } } as ConvBlock;
    const r = render(<Probe feed={feed('s1', 'page-1', null, 4)} />);
    act(() => opened[0]!.set([{ ...reply('Partial'), key: 'r0:0' }]));
    act(() => opened[0]!.set([{ ...reply('Partial', false), key: 'r0:0' }, end]));
    act(() => opened[0]!.set([{ ...reply('Partial', false), key: 'r0:0' }, end, { ...reply('Second'), key: 'r1:0' }]));
    expect(seen.at(-1)!.tail()).toMatchObject({ key: 'r1:0', text: 'Second' });
    act(() => opened[0]!.set([end, { ...reply('Second', false), key: 'r1:0' }]));
    r.rerender(<Probe feed={feed('s1', 'page-2', null, 5)} />);
    expect(seen.at(-1)!.tail()).toBeNull();
    act(() => opened[0]!.set([end, { ...reply('Second', false), key: 'r1:0' }, { ...reply('Third'), key: 'r2:0' }]));
    expect(seen.at(-1)!.tail()).toMatchObject({ key: 'r2:0', text: 'Third' });
    act(() => opened[0]!.set([end, { ...reply('Third', false), key: 'r2:0' }]));
    r.rerender(<Probe feed={feed('s1', 'page-3', null, 6)} />);
    expect(seen.at(-1)!.tail()).toBeNull();
  });

  it.each([
    ['failed', 'max_steps'],
    ['cancelled', ''],
  ])('a reply whose turn ended %s (%s) still gets its row: that row does not hide the next reply', (state, code) => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const end = { k: 'line', key: 'end0', text: 'It ended', tone: 'bad', end: { state, code } } as ConvBlock;
    const r = render(<Probe feed={feed('s1', 'page-1', null, 4)} />);
    act(() => opened[0]!.set([{ ...reply('First'), key: 'r0:0' }]));
    act(() => opened[0]!.set([{ ...reply('First', false), key: 'r0:0' }, end]));
    act(() => opened[0]!.set([{ ...reply('First', false), key: 'r0:0' }, end, { ...reply('Second'), key: 'r1:0' }]));
    r.rerender(<Probe feed={feed('s1', 'page-2', null, 5)} />);
    expect(seen.at(-1)!.tail()).toMatchObject({ key: 'r1:0', text: 'Second' });
    r.rerender(<Probe feed={feed('s1', 'page-3', null, 6)} />);
    expect(seen.at(-1)!.tail()).toBeNull();
  });

  it('a reply after leaving the tab and coming back is told too, though the session numbers it as the last one', () => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const ends = vi.fn();
    const r = render(<Probe feed={feed('s1', 'page-1', null, 4, ends)} />);
    act(() => opened[0]!.set([{ ...reply('First'), key: 'r1' }]));
    act(() => opened[0]!.set([{ ...reply('First', false), key: 'r1' }]));
    expect(ends).toHaveBeenCalledTimes(1);
    r.rerender(<Probe feed={feed(null, 'page-2', null, 5, ends)} />);
    r.rerender(<Probe feed={feed('s1', 'page-2', null, 5, ends)} />);
    act(() => opened.at(-1)!.set([{ ...reply('Second'), key: 'r1' }]));
    act(() => opened.at(-1)!.set([{ ...reply('Second', false), key: 'r1' }]));
    expect(ends).toHaveBeenCalledTimes(2);
  });

  it("a reply already streaming as the log's first page comes is not that page's; its own row, later, hides it", () => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const ends = vi.fn();
    const r = render(<Probe feed={{ ...feed('s1', '', null, -1, ends), page: undefined }} />);
    act(() => opened[0]!.set([{ ...reply('Now'), key: 'r1' }]));
    r.rerender(<Probe feed={feed('s1', 'page-1', null, 4, ends)} />);
    expect(seen.at(-1)!.tail()).toMatchObject({ key: 'r1', writing: true });
    expect(ends).not.toHaveBeenCalled();
    r.rerender(<Probe feed={feed('s1', 'page-2', null, 5, ends)} />);
    expect(seen.at(-1)!.tail()).toBeNull();
  });

  it('a reply paused for an approval has not ended; an end that comes with the next reply already streaming is told', () => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const ends = vi.fn();
    render(<Probe feed={feed('s1', 'page-1', null, 4, ends)} />);
    act(() => opened[0]!.set([{ ...reply('First'), key: 'r1' }]));
    act(() => opened[0]!.set([{ ...reply('First', false), key: 'r1', unfinished: true } as ConvBlock]));
    expect(ends).not.toHaveBeenCalled();
    expect(seen.at(-1)!.tail()).toMatchObject({ text: 'First', done: false, writing: false });
    act(() => opened[0]!.set([{ ...reply('First, more'), key: 'r1' }]));
    expect(ends).not.toHaveBeenCalled();
    act(() => opened[0]!.set([{ ...reply('First, more', false), key: 'r1' }, { ...reply('Second'), key: 'r2' }]));
    expect(ends).toHaveBeenCalledTimes(1);
    expect(seen.at(-1)!.tail()).toMatchObject({ key: 'r2', writing: true });
  });

  it('a kept reply belongs to its source: leaving the tab, the computer turning unknown, or another session discards it for good', () => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    const r = render(<Probe feed={feed('s1', 'page-1', null, 4)} />);
    act(() => opened[0]!.set([{ ...reply('Kept text'), key: 'r1' }]));
    act(() => opened[0]!.set([{ ...reply('Kept text, done', false), key: 'r1' }]));
    expect(seen.at(-1)!.tail()).toMatchObject({ text: 'Kept text, done', done: true });
    // Off the tab, then back, before the new hold says anything: nothing of the old reply.
    r.rerender(<Probe feed={feed(null, 'page-1', null, 4)} />);
    seen = [];
    r.rerender(<Probe feed={feed('s1', 'page-1', null, 4)} />);
    expect(seen.every((s) => s.tail() === null)).toBe(true);
    // The computer turning unknown: no hold, and no text either.
    act(() => opened.at(-1)!.set([{ ...reply('Second'), key: 'r2' }]));
    expect(seen.at(-1)!.tail()?.text).toBe('Second');
    seen = [];
    r.rerender(<Probe feed={feed('s1', 'page-1', null, 4)} home={null} />);
    r.rerender(<Probe feed={feed('s1', 'page-1', null, 4)} home={null} />);
    expect(seen.every((s) => s.tail() === null)).toBe(true);
    // s1 -> s2 -> s1: the first session's text does not come back.
    r.rerender(<Probe feed={feed('s1', 'page-1', null, 4)} />);
    act(() => opened.at(-1)!.set([{ ...reply('Third'), key: 'r3' }]));
    r.rerender(<Probe feed={feed('s2', 'page-1', null, 4)} />);
    seen = [];
    r.rerender(<Probe feed={feed('s1', 'page-1', null, 4)} />);
    expect(seen.every((s) => s.tail() === null)).toBe(true);
  });

  it('is read-only: no send, every write refused, never a gate (the page pins the one card); the page is handed back unchanged', () => {
    const { p, opened } = fakeProvider();
    provideConversations(p);
    render(<Probe feed={feed('s1', 'the-log-page', 't-9')} />);
    act(() => opened[0]!.set([reply('x')], [gate]));
    const s = seen.at(-1)!;
    expect(isActive(s)).toBe(false);
    expect(s.kind).toBe('bot');
    expect(s.ref).toEqual({ bot: 'chief' });
    expect(s.snapshot().gates).toEqual([]);
    expect(s.snapshot().turnId).toBe('t-9');
    for (const a of ['send', 'decide', 'answer', 'stopTurn', 'check'] as const) expect(s.can(a).ok).toBe(false);
    expect(s.page()).toBe('the-log-page');
    expect(watchRankFits).toBe(true);
  });
});
