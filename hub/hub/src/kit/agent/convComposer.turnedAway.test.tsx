// Vitest: a message the agent turned away goes back into its chat's box (convComposer.ts bringBack): only while that is empty and no send is
// out, never beside what the person typed, never sent by itself, and not lost in a reload of the tab. A reload is the record in memory gone
// while the tab's storage stays.
// drawn: the words go back in an effect of the box's own hook, which runs only where a component is mounted
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@core', async (real) => ({ ...(await real<object>()), capture: () => ({ account: 'acc' }) }));
import { attemptsOf, reloadForTests, resetAttemptsForTests, takeBackToDraft, useConvComposer, type ComposerFiles } from './convComposer';
import { mentionsPacked } from '../mention/mention.pure';
import { mentionsKept } from '../mention/mention.kept';
import { queuedOf, resetQueuedForTests, setQueued } from './queuedSend';
import type { ActiveSource, ConvBlock, ConvSnapshot, PendingRef, SendOutcome } from './source';

const T1 = 'acc|c1|r1|s1', T2 = 'acc|c1|r1|s2';
const FILES: ComposerFiles = { take: () => ({ parts: {}, drop: () => {} }) };

/** A chat whose agent turned these messages away. Each is handed back once, as the engine does it; `full`: its files have no room. */
function chat(...start: { text: string; files?: boolean; full?: boolean }[]) {
  const subs = new Set<() => void>();
  const rows = new Map<string, { text: string; files?: boolean; full?: boolean; back?: boolean }>();
  const sends: { answer: (o: SendOutcome) => void }[] = [];
  let snap: ConvSnapshot;
  const draw = () => {
    const blocks = [...rows].map(([key, r]): ConvBlock => ({ k: 'user', key, text: r.text, at: 1, turnedAway: true, req: { key, kind: 'turn' },
      ...(r.files ? { files: [{ id: 'f', kind: 'text', name: 'a.txt' }] } : {}), ...(r.back || !r.text ? {} : { actions: ['takeBack'] as const }) }));
    snap = { facts: { turn: false, gate: 'none', reach: 'ok', state: 'idle' }, blocks, gates: [], turnConfirmed: true } as unknown as ConvSnapshot;
    for (const f of [...subs]) f();
  };
  const add = (...more: typeof start) => { for (const r of more) rows.set('k' + rows.size, { ...r }); draw(); };
  add(...start);
  const src = {
    kind: 'session', snapshot: () => snap, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; }, can: () => ({ ok: true }),
    send: vi.fn(() => new Promise<SendOutcome>((answer) => sends.push({ answer }))),
    takeBack: vi.fn((p: PendingRef) => {
      const r = rows.get(p.key)!;
      if (r.back) return { k: 'refused', code: 'not_editable' };
      if (r.full) return { k: 'refused', code: 'draft_full' };
      r.back = true;
      draw();
      return { k: 'text', text: r.text, files: 0 };
    }),
  } as unknown as ActiveSource & { send: ReturnType<typeof vi.fn>; takeBack: ReturnType<typeof vi.fn> };
  return { src, sends, add: (...more: typeof start) => act(() => add(...more)) };
}
/** `files` null: a box that shows none. */
const box = (src: ActiveSource, target = T1, files: ComposerFiles | null = FILES) => renderHook(() => useConvComposer(src, target, files ?? undefined));
/** The tab is loaded again: the page finds the chat as the agent knows it, without the words. */
const reload = () => { cleanup(); reloadForTests(); return chat({ text: '' }); };

beforeEach(() => { sessionStorage.clear(); resetAttemptsForTests(); });
afterEach(() => { cleanup(); resetAttemptsForTests(); resetQueuedForTests(); });

describe('a message the agent turned away', () => {
  it('stands in the empty box again, also after a reload, and nothing is sent', () => {
    const c = chat({ text: 'Keep these words' });
    expect(box(c.src).result.current.attempts.draft).toBe('Keep these words');
    expect(c.src.send).not.toHaveBeenCalled();
    const again = reload(), h = box(again.src);
    expect(h.result.current.attempts).toEqual({ draft: 'Keep these words', send: null, stop: null });
    expect(again.src.send).not.toHaveBeenCalled();
  });

  it('comes back when its own send is answered: that answer empties the box first', async () => {
    const c = chat();
    const h = box(c.src);
    act(() => h.result.current.setDraft('Keep these words'));
    act(() => h.result.current.send());
    c.add({ text: 'Keep these words' });
    expect(c.src.takeBack, 'its answer is out: it would take the words away again').not.toHaveBeenCalled();
    await act(async () => { c.sends[0]!.answer({ k: 'done' }); await Promise.resolve(); });
    expect(h.result.current.attempts).toMatchObject({ draft: 'Keep these words', send: null });
    expect(c.src.send).toHaveBeenCalledTimes(1);
    expect(c.src.takeBack).toHaveBeenCalledTimes(1);
  });

  it('emptied again by the person, it stays away', () => {
    const c = chat({ text: 'Keep these words' });
    const h = box(c.src);
    act(() => h.result.current.setDraft(''));
    expect(h.result.current.attempts.draft).toBe('');
    expect(c.src.takeBack).toHaveBeenCalledTimes(1);
  });

  it('never beside what was typed since: that stands alone, and the row keeps its Edit; the box empty again, the words come', () => {
    const c = chat();
    const h = box(c.src);
    act(() => h.result.current.setDraft('Something else'));
    c.add({ text: 'Keep these words' });
    expect(h.result.current.attempts.draft).toBe('Something else');
    expect(c.src.takeBack).not.toHaveBeenCalled();
    act(() => h.result.current.setDraft(''));
    expect(h.result.current.attempts.draft).toBe('Keep these words');
  });

  it('typed since, and then a reload: both stand there, the typed words first, each once', () => {
    const c = chat();
    const h = box(c.src);
    act(() => h.result.current.setDraft('Something else'));
    c.add({ text: 'First' }, { text: 'Second' });
    act(() => h.result.current.setDraft('Something else, longer'));
    expect(box(reload().src).result.current.attempts.draft).toBe('Something else, longer\n\nFirst\n\nSecond');
    expect(box(reload().src).result.current.attempts.draft).toBe('Something else, longer\n\nFirst\n\nSecond');
  });

  it('two at once come in their order', () => {
    expect(box(chat({ text: 'First' }, { text: 'Second' }).src).result.current.attempts.draft).toBe('First\n\nSecond');
  });

  it('the chat left and opened anew without its words: what waited beside the draft is not lost', () => {
    const c = chat();
    const h = box(c.src);
    act(() => h.result.current.setDraft('Something else'));
    c.add({ text: 'Keep these words' });
    h.unmount();
    const anew = box(chat({ text: '' }).src);
    expect(anew.result.current.attempts.draft).toBe('Something else');
    act(() => anew.result.current.setDraft(''));
    expect(anew.result.current.attempts.draft).toBe('Keep these words');
  });

  it('and with one more turned away after that, neither is lost', () => {
    const c = chat();
    const h = box(c.src);
    act(() => h.result.current.setDraft('Something else'));
    c.add({ text: 'First' });
    h.unmount();
    const later = chat({ text: '' }), anew = box(later.src);
    later.add({ text: 'Second' });
    act(() => anew.result.current.setDraft(''));
    expect(anew.result.current.attempts.draft).toBe('First\n\nSecond');
  });

  it('a short one that is part of a word in the box is not taken for standing there', () => {
    const c = chat();
    const h = box(c.src);
    act(() => h.result.current.setDraft('Look at this'));
    c.add({ text: 'ok' });
    expect(box(reload().src).result.current.attempts.draft).toBe('Look at this\n\nok');
  });

  it('no room in the tab\'s storage for both: what was typed is kept', () => {
    const c = chat(), long = 'x'.repeat(199_990);
    const h = box(c.src);
    act(() => h.result.current.setDraft(long));
    c.add({ text: 'Keep these words' });
    expect(box(reload().src).result.current.attempts.draft).toBe(long);
  });

  it.each([
    ['its files have no room', { text: 'Read this', files: true, full: true }, FILES],
    ['this box shows no files', { text: 'Look at it', files: true }, null],
  ])('%s: the row keeps all of it, and a reload still finds the words', (_why, row, files) => {
    const c = chat(row);
    expect(box(c.src, T1, files).result.current.attempts.draft).toBe('');
    expect(box(reload().src, T1, files).result.current.attempts.draft).toBe(row.text);
  });

  it('while the box holds a message for later, none comes: it would go out by itself; once that is settled, it comes', () => {
    const c = chat();
    const h = box(c.src);
    act(() => setQueued(T1, 'on'));
    c.add({ text: 'Keep these words' });
    expect(h.result.current.attempts.draft).toBe('');
    expect(c.src.takeBack).not.toHaveBeenCalled();
    act(() => setQueued(T1, null));
    expect(h.result.current.attempts.draft).toBe('Keep these words');
    expect(c.src.send).not.toHaveBeenCalled();
  });

  it('brought by Edit to a message held for later: that one waits for the person, too', () => {
    act(() => { takeBackToDraft(T1, 'Something else'); setQueued(T1, 'on'); takeBackToDraft(T1, 'Keep these words'); });
    expect(attemptsOf(T1).draft).toBe('Something else\n\nKeep these words');
    expect(queuedOf(T1)).toBeNull();
  });

  it('is its own chat\'s alone', () => {
    box(chat({ text: 'Keep these words' }).src);
    expect(attemptsOf(T2).draft).toBe('');
  });

  it('keeps what it mentions, also over a reload beside other words', async () => {
    mentionsKept.signIn('acc');
    const notes = { kind: 'file' as const, computer: { id: 'c2', name: 'borealis' }, path: '/home/user/notes.txt', name: 'notes.txt', text: '@notes.txt' };
    const c = chat();
    const h = box(c.src);
    act(() => h.result.current.setDraft('Something else'));
    c.add({ text: mentionsPacked('Read @notes.txt please', [notes]) });
    cleanup();
    reloadForTests();
    mentionsKept.signIn('');
    mentionsKept.signIn('acc');
    expect(attemptsOf(T1).draft).toBe('Something else\n\nRead @notes.txt please');
    await Promise.resolve();
    expect([...mentionsKept.of(T1).keys()]).toEqual(['@notes.txt']);
  });
});

describe('a message that was sent and taken', () => {
  it('is never handed back', () => {
    const src = { kind: 'session', subscribe: () => () => {}, can: () => ({ ok: true }), send: vi.fn(), takeBack: vi.fn(),
      snapshot: ((s) => () => s)({ facts: { turn: false, gate: 'none', reach: 'ok', state: 'idle' }, turnConfirmed: true, gates: [],
        blocks: [{ k: 'user', key: 'a', text: 'Fine', at: 1, req: { key: 'a', kind: 'turn' } }, { k: 'user', key: 'b', text: 'Not sent', at: 1, req: { key: 'b', kind: 'turn' }, actions: ['takeBack'] }] }) } as unknown as ActiveSource;
    expect(box(src).result.current.attempts.draft).toBe('');
    expect(src.takeBack).not.toHaveBeenCalled();
  });
});
