// Search in the text of all notes: what is taken from an answer, the order, the marks, and what goes along with a question to AI.
import { describe, expect, it, vi } from 'vitest';
import { askContext, askWords, bestFor, canFind, inOrder, marked, oneEach, parseHits, parseNotebooks, pathOf, stillFits, withTitles, type FoundOn, type Hit } from './find';
import type { Computer, Row } from './types';
import { findForQuestion } from './useFind';

const C = 'aaaaaaaaaaaaaaaaaaaaaaaa', NB = 'bbbbbbbbbbbbbbbbbbbbbbbb', ME = 'cccccccccccccccccccccccc';
const id = (n: number) => String(n).padStart(24, 'd');
const nb = { id: NB, name: 'Team', userId: ME };
const atlas: Computer = { id: C, projectId: 'p', name: 'atlas', state: 'running' };
const hit = (n: number, o: Partial<Hit> = {}): Hit => ({ id: `${C}~${id(n)}`, computerId: C, computer: 'atlas', nodeId: id(n), notebookId: NB, userId: ME, title: `Note ${n}`, place: 'Work', line: null, comment: false, at: n, ...o });

describe('what Notes answers', () => {
  it('reads the notebooks this person may open, each with the person\'s own id there', () => {
    expect(parseNotebooks({ notebooks: [
      { id: NB, name: 'Team', user: { id: ME, role: 'owner' }, status: 1 }, { id: id(1), name: 'Out', user: { id: ME, role: 'none' } }, { id: 'x', name: 'Bad', user: { id: ME, role: 'owner' } },
    ] })).toEqual([nb]);
    expect(parseNotebooks({})).toBeNull();
  });

  it('keeps pages and comments with their place, and names a notebook only where it is not the usual one', () => {
    const body = { items: [
      { type: 'page', nodeId: id(1), name: 'a/b', path: 'Work/Plans/a\\/b', excerpt: 'the restore took nine minutes', changedAt: '2026-12-30T07:00:00Z' },
      { type: 'comment', nodeId: id(2), name: 'Plan', path: 'Work/Plan', excerpt: 'restore again?', changedAt: null },
      { type: 'file', nodeId: id(3), name: 'x.png', path: 'Work/x.png', excerpt: null },
      { type: 'record', nodeId: id(4), name: 'Fix login', path: 'Work/Bugs/Fix login', excerpt: 'after the restore', changedAt: null },
    ], nextCursor: 'more', partial: false };
    const said = parseHits(body, atlas, nb, false)!;
    expect(said.hits.map((h) => [h.title, h.place, h.notebook, h.comment])).toEqual([['a/b', 'Work / Plans', 'Team', false], ['Plan', 'Work', 'Team', true], ['Fix login', 'Work / Bugs', 'Team', false]]);
    expect(said.hits.map((h) => h.entry)).toEqual([undefined, undefined, true]);
    // An entry has fields beside its text: the agent gets the command for both.
    const told = askContext([said.hits[2]!], () => 'https://notes.example.com', [], 1500).text;
    expect(told).toContain(`notes document get --notebook-id ${NB} --node-id ${id(4)} --format md (its text)`);
    expect(told).toContain(`notes nodes get --notebook-id ${NB} --node-id ${id(4)} -o json (its fields)`);
    // Notes in a browser opens no other notebook than the usual one: no link into it, its place is named.
    expect(told).toContain('Fix login (on atlas, in Team / Work / Bugs)');
    expect(told).not.toContain('link: ');
    expect(said.more).toBe(true);
    expect(parseHits(body, atlas, nb, true)!.hits[0]!.notebook).toBeUndefined();
    expect(parseHits({ items: 'x' }, atlas, nb, true)).toBeNull();
    expect(pathOf('a\\/b/c')).toEqual(['a/b', 'c']);
    // A note without a title keeps its section.
    expect(pathOf('Work/')).toEqual(['Work', '']);
  });
});

describe('the finds', () => {
  it('one row a note, titles before texts, then the last changed', () => {
    expect(oneEach([hit(1, { comment: true, line: 'c' }), hit(1, { line: 'text' })])).toEqual([hit(1, { line: 'text' })]);
    expect(inOrder([hit(1), hit(9), hit(5, { title: 'The réstore' }), hit(2, { title: 'Restore' })], 'restore').map((h) => h.nodeId)).toEqual([id(2), id(5), id(9), id(1)]);
  });

  it('a listed title stands in only where its computer has not answered or cannot search', () => {
    const row = { id: `${C}~${id(7)}`, computerId: C, computer: 'atlas', userId: ME, note: { id: id(7) }, title: 'Restore', section: 'Work', at: 1 } as Row;
    expect(withTitles([], [row], {}, 'rest').map((h) => h.id)).toEqual([row.id]);
    expect(withTitles([], [row], { [C]: { state: 'titles' } }, 'rest')).toHaveLength(1);
    expect(withTitles([], [row], { [C]: { state: 'ok', hits: [], more: false, partial: false } }, 'rest')).toHaveLength(0);
    expect(withTitles([], [row], {}, '""')).toHaveLength(0);
  });

  it('quotes alone are nothing to look for', () => {
    expect(['""', '"  "', 'a', '  '].map(canFind)).toEqual([false, false, false, false]);
    expect(['ab', '"a b"', '??'].map(canFind)).toEqual([true, true, true]);
  });

  it('while new words are asked, only those of the finds before stay that surely hold them', () => {
    expect(stillFits([hit(1, { line: 'restore it' }), hit(2, { title: 'Restore plan' }), hit(3)], 'restore pl').map((h) => h.nodeId)).toEqual([id(2)]);
    expect(stillFits([hit(1)], '""')).toEqual([]);
  });

  it('marks every word found, also with accents and in another order, and starts near the first', () => {
    expect(marked('The Réstore of a snapshot', 'snapshot restore')).toEqual([{ text: 'The ', hit: false }, { text: 'Réstore', hit: true }, { text: ' of a ', hit: false }, { text: 'snapshot', hit: true }]);
    const far = marked(`${'many words before it '.repeat(6)}restore`, 'restore');
    expect(far[0]!.text.startsWith('…')).toBe(true);
    expect(far.map((x) => x.text).join('').length).toBeLessThan(40);
    // A Korean syllable is taken apart to compare it, an accent can be a sign of its own: the marks stay on the right signs.
    expect(marked('새 백업 일정', '백업')).toEqual([{ text: '새 ', hit: false }, { text: '백업', hit: true }, { text: ' 일정', hit: false }]);
    expect(marked(`${'매일 하는 일 '.repeat(8)}백업`, '백업').at(-1)).toEqual({ text: '백업', hit: true });
    expect(marked('The Re\u0301store\u0301 now', 'restore')).toEqual([{ text: 'The ', hit: false }, { text: 'Re\u0301store\u0301', hit: true }, { text: ' now', hit: false }]);
    expect(marked('nothing here', 'restore')).toEqual([{ text: 'nothing here', hit: false }]);
  });
});

describe('a question to AI', () => {
  it('looks for the words that say something', () => {
    expect(askWords('How do I restore the backup?')).toEqual(expect.arrayContaining(['restore', 'backup']));
    expect(askWords('How do I restore the backup?')).not.toContain('the');
    // Short signs alone are looked for all the same: a question nobody was asked would claim that nothing is there.
    expect(askWords('a b')).not.toEqual([]);
    expect(askWords('??')).toEqual(['??']);
  });

  it('puts the note with most of the words first', () => {
    expect(bestFor([[hit(1), hit(9)], [hit(1)]]).map((h) => h.nodeId)).toEqual([id(1), id(9)]);
  });

  it('takes along how each note is read and linked, and who was not searched, within the room there is', () => {
    const base = () => 'https://notes.example.test/';
    const { text, count } = askContext([hit(1), hit(2)], base, ['harbor'], 3000);
    expect(count).toBe(2);
    expect(text).toContain(`hoody --computer ${C} notes document get --notebook-id ${NB} --node-id ${id(1)} --format md`);
    expect(text).toContain('link: https://notes.example.test/');
    expect(text).toContain('could not be searched, or not fully, say so in the answer: harbor.');
    expect(text).not.toContain('Only the first');
    for (const room of [1500, 1501, 1700, 2000]) {
      const tight = askContext(Array.from({ length: 12 }, (_, i) => hit(i)), base, ['harbor'], room, 100);
      expect(Array.from(tight.text).length).toBeLessThanOrEqual(room);
      expect(tight.count).toBeLessThan(12);
      expect(tight.text).toContain('harbor');
      expect(tight.text).toContain('Only the first 100 computers were searched');
    }
    const long = askContext([], base, Array.from({ length: 60 }, () => 'x'.repeat(300)), 1500);
    expect(Array.from(long.text).length).toBeLessThanOrEqual(1500);
    expect(long.text).toContain('and 40 more');
  });

  it('asks every running computer for each word and names those that did not answer, are too old or do not run', async () => {
    const other = (name: string, state: Computer['state'] = 'running'): Computer => ({ ...atlas, id: name, name, state });
    const find = vi.fn(async (c: Computer, _q: string): Promise<FoundOn> => (c.name === 'atlas' || c.name === 'half' ? { state: 'ok', hits: [hit(1)], more: false, partial: c.name === 'half' } : c.name === 'granite' ? { state: 'titles' } : { state: 'away' }));
    const said = await findForQuestion({ find } as never, [atlas, other('granite'), other('silent'), other('half'), other('off', 'stopped')], 'restore backup');
    expect(said.hits.map((h) => h.nodeId)).toEqual([id(1)]);
    expect(said.missed).toEqual(['granite', 'silent', 'half', 'off']);
    expect(find.mock.calls.filter(([c]) => c.name === 'off')).toEqual([]);
    expect(find).toHaveBeenCalledTimes(8);
  });
});
