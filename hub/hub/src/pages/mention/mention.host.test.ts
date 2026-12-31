// Which computers "@" shows, and how their contents are read: nothing of another realm, not even by name, and one silent computer holds up
// no other.
import { describe, expect, it, vi } from 'vitest';
import { mentionsKept } from '@kit';
import type { FilesComputer } from '../files/links';
import { ownWords, withMentions } from './mentionSource';
import { mentionReads, plainName, terminalsOf } from './reads';
import { mentionComputers } from './useMentionHost';

const REALM = '1'.repeat(24), OTHER = '2'.repeat(24);
const pc = (id: string, realms: string[] | undefined, status = 'running'): FilesComputer => ({ id, name: `pc-${id}`, project_id: 'p', server_name: 's', status, rules: 'open', ...(realms ? { realm_ids: realms } : {}) });
const names = (list: readonly { name: string }[]) => list.map((c) => c.name);
const own = { id: 'c', name: 'pc-c', project: 'p', server: 's', folder: '' };

describe('the computers of "@"', () => {
  const rows = [pc('a', [REALM]), pc('b', [OTHER]), pc('c', [REALM]), pc('d', undefined)];
  it('are those of the chat\'s realm, its own first; another realm\'s, and one that does not say, are not named', () => {
    expect(names(mentionComputers(rows, { realm: REALM, own }, () => undefined))).toEqual(['pc-c', 'pc-a']);
  });
  it('are all of the account\'s for a chat that has the whole account', () => {
    expect(names(mentionComputers(rows, { realm: 'global', own }, () => undefined))).toEqual(['pc-c', 'pc-a', 'pc-b', 'pc-d']);
  });
  it('stay in sight with the reason when the Bot may not use them', () => {
    const list = mentionComputers(rows, { realm: REALM, own: null, reach: (c) => (c.id === 'a' ? { why: 'Not on the list' } : null) }, () => undefined);
    expect(list.find((c) => c.id === 'a')?.off).toEqual({ why: 'Not on the list' });
    expect(list.find((c) => c.id === 'c')?.off).toBeUndefined();
  });
});

describe('a message with "@" that comes back', () => {
  it('has its mentions again in the draft, and goes again with one list', () => {
    const m = { kind: 'note' as const, computer: { id: 'c'.repeat(24), name: 'borealis' }, id: 'n1', notebook: 'nb1', name: 'Plan' };
    const words = 'Read @borealis/notes:Plan, please';
    const sent = withMentions(words, { known: new Map([['@borealis/notes:Plan', m]]) });
    expect(sent).not.toBe(words);
    expect(mentionsKept.takenBack('draft', sent, ownWords(sent), '')).toBe(words);
    const known = mentionsKept.of('draft');
    expect(withMentions(words, { known })).toBe(sent);
    expect(withMentions(sent, { known })).toBe(sent);
  });
  it('gets its own list also beside pasted words that hold the list of another message', () => {
    const at = (id: string, name: string) => ({ kind: 'note' as const, computer: { id: id.repeat(24), name: 'borealis' }, id, notebook: 'nb1', name });
    const other = withMentions('Read @Old', { known: new Map([['@Old', at('d', 'Old')]]) });
    const sent = withMentions(`${other}\nand @Plan`, { known: new Map([['@Plan', at('c', 'Plan')]]) });
    expect(sent).toContain('1. @Plan = note');
    expect(ownWords(sent)).toContain('and @Plan');
    // A pasted list that names another thing under the same words does not stand for the one picked here.
    const twice = withMentions(withMentions('@Plan', { known: new Map([['@Plan', at('d', 'Plan')]]) }), { known: new Map([['@Plan', at('c', 'Plan')]]) });
    expect(twice.slice(twice.lastIndexOf('1. @Plan'))).toContain('c'.repeat(24));
    const mine = withMentions(`@Plan and this:\n${other}`, { known: new Map([['@Plan', at('c', 'Plan')]]) });
    expect(mine.lastIndexOf('1. @Plan = note')).toBeGreaterThan(mine.indexOf('1. @Old = note'));
  });
  it('takes nothing from the draft it comes back to: another note of that title there stays the one it was', () => {
    const plan = (id: string) => ({ kind: 'note' as const, computer: { id: 'c'.repeat(24), name: 'borealis' }, id, notebook: 'nb1', name: 'Plan' });
    const sent = withMentions('first @borealis/notes:Plan', { known: new Map([['@borealis/notes:Plan', plan('n1')]]) });
    mentionsKept.add('two', [['@borealis/notes:Plan', plan('n2')]]);
    const back = mentionsKept.takenBack('two', sent, ownWords(sent), 'then @borealis/notes:Plan');
    expect(back).toBe('first @"borealis/notes:Plan (2)"');
    const known = mentionsKept.of('two');
    expect([known.get('@borealis/notes:Plan')?.id, known.get('@"borealis/notes:Plan (2)"')?.id]).toEqual(['n2', 'n1']);
  });
});

describe('the reads of "@"', () => {
  const tick = () => new Promise((r) => { setTimeout(r, 0); });
  it('ask once while the answer is out or fresh, and again later with the last answer still in sight', async () => {
    let now = 1000;
    const reads = mentionReads(() => now);
    const read = vi.fn(async () => ['x']);
    reads.ask('k', read);
    reads.ask('k', read);
    expect(reads.get('k')).toBe('reading');
    await tick();
    expect(reads.get('k')).toEqual(['x']);
    reads.ask('k', read);
    expect(read).toHaveBeenCalledTimes(1);
    now += 20_000;
    reads.ask('k', () => Promise.reject(new Error('gone')));
    expect(reads.get('k')).toEqual(['x']);
    await tick();
    expect(reads.get('k')).toEqual(['x']);
  });
  it('are not held up by a computer that does not answer', async () => {
    const reads = mentionReads();
    reads.ask('silent', () => new Promise<never>(() => undefined));
    reads.ask('well', async () => ['y']);
    reads.ask('bad', () => Promise.reject(new Error('no')));
    await tick();
    expect([reads.get('silent'), reads.get('well'), reads.get('bad')]).toEqual(['reading', ['y'], 'failed']);
  });
  it('say that they read again after a failure, so Enter waits for the answer', async () => {
    let now = 1000;
    const reads = mentionReads(() => now);
    reads.ask('k', () => Promise.reject(new Error('no')));
    await tick();
    now += 20_000;
    const heard = vi.fn();
    reads.subscribe(heard);
    reads.ask('k', () => new Promise<never>(() => undefined));
    expect(reads.get('k')).toBe('reading');
    expect(heard).toHaveBeenCalledTimes(1);
  });
  it('leave out a name a message can\'t carry', () => {
    expect(['plan.md', 'two\nlines', 'joined\u2060name', ''].map(plainName)).toEqual([true, false, false, false]);
  });
  it('of a search run once for each computer, and what the person opens is read past them', async () => {
    const reads = mentionReads();
    const silent = () => new Promise<never>(() => undefined);
    const later = vi.fn(async () => ['late']);
    for (let i = 0; i < 6; i++) for (const s of ['notes', 'programs']) reads.ask(`${s}|${i}`, silent, String(i));
    reads.ask('notes|9', later, '9');
    reads.ask('folder|1|/', async () => ['here']);
    await tick();
    expect(later).not.toHaveBeenCalled();
    expect(reads.get('folder|1|/')).toEqual(['here']);
    reads.ask('notes|9', later);
    await tick();
    expect(reads.get('notes|9')).toEqual(['late']);
    expect(later).toHaveBeenCalledTimes(1);
  });
  it('of a search give up on a silent computer, so the next one is asked', async () => {
    vi.useFakeTimers();
    try {
      const reads = mentionReads();
      for (let i = 0; i < 6; i++) reads.ask(`notes|${i}`, () => new Promise<never>(() => undefined), String(i));
      reads.ask('notes|7', async () => ['x'], '7');
      await vi.advanceTimersByTimeAsync(7000);
      expect([reads.get('notes|0'), reads.get('notes|7')]).toEqual(['failed', ['x']]);
    } finally { vi.useRealTimers(); }
  });
  it('that the person opens have their own time, whatever a search did there', async () => {
    vi.useFakeTimers();
    try {
      const reads = mentionReads();
      const slowly = () => new Promise<string[]>((r) => { setTimeout(() => r(['late']), 8000); });
      reads.ask('notes|1', slowly, '1');
      await vi.advanceTimersByTimeAsync(6500);
      expect(reads.get('notes|1')).toBe('failed');
      reads.ask('notes|1', slowly);
      await vi.advanceTimersByTimeAsync(8500);
      expect(reads.get('notes|1')).toEqual(['late']);
      // One that a search has under way goes on for as long.
      reads.ask('notes|2', slowly, '2');
      await vi.advanceTimersByTimeAsync(3000);
      reads.ask('notes|2', slowly);
      await vi.advanceTimersByTimeAsync(5500);
      expect(reads.get('notes|2')).toEqual(['late']);
    } finally { vi.useRealTimers(); }
  });
  it('of a search ask the computers that answer before the next question to a silent one', async () => {
    vi.useFakeTimers();
    try {
      const reads = mentionReads();
      for (let i = 0; i < 6; i++) for (const s of ['notes', 'programs', 'terminals']) reads.ask(`${s}|${i}`, () => new Promise<never>(() => undefined), String(i));
      for (const s of ['notes', 'programs', 'terminals']) reads.ask(`${s}|7`, async () => ['x'], '7');
      await vi.advanceTimersByTimeAsync(6500);
      expect(['notes|7', 'programs|7', 'terminals|7'].map((k) => reads.get(k))).toEqual([['x'], ['x'], ['x']]);
    } finally { vi.useRealTimers(); }
  });
  it('keep nothing of what was typed in a terminal, and leave out desktops', () => {
    const list = terminalsOf([{ terminal_id: '3', desktop_mode: false, command_history: ['secret'] }, { terminal_id: '1601', desktop_mode: true }], (id) => `Terminal ${id}`);
    expect(list).toEqual([{ id: '3', name: 'Terminal 3' }]);
  });
});
