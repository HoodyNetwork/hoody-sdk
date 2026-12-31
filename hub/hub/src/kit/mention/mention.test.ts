import { describe, expect, it } from 'vitest';
import { lookup } from '../strings';
import { mentionList, mentionRank, mentionSearched, mentionWants, type MentionWorld } from './mention.list';
import { mentionAsk, mentionBody, mentionDistinct, mentionErased, mentionName, mentionPicked, mentionPieces, mentionRemoved, mentionTokenAt, mentionTokens, mentionWritten, mentionsIn, mentionsPacked, mentionsSpoken, mentionsUnpacked, type Mention, type Mentioned } from './mention.pure';
import strings from './strings.en.json';

const NOVA = { id: 'a'.repeat(24), name: 'nova' };
const BOREALIS = { id: 'b'.repeat(24), name: 'borealis' };
const own = { id: NOVA.id, folder: '/home/user/app' };
const t = ((key: string, vars?: Record<string, string | number>) => lookup(strings, key, vars)) as Parameters<typeof mentionList>[2];
const file = (computer: typeof NOVA, path: string): Mention => ({ kind: 'file', computer, path, name: path.split('/').pop() as string });
const note: Mention = { kind: 'note', computer: BOREALIS, id: 'n1', notebook: 'nb1', name: 'Release "2.4" plan' };

describe('the token at the caret', () => {
  it('is found at the start, after a space and after a bracket, never inside a word', () => {
    expect(mentionTokenAt('@bor', 4)?.query).toBe('bor');
    expect(mentionTokenAt('see (@bor', 9)?.query).toBe('bor');
    expect(mentionTokenAt('mail a@b.example', 16)).toBeNull();
  });
  it('is found right after a letter of a script that sets no spaces', () => {
    expect(mentionTokenAt('比较@bor', 6)?.query).toBe('bor');
    expect(mentionTokenAt('확인，@bor', 7)?.query).toBe('bor');
  });
  it('holds spaces in its quoted form and is over after the closing quote', () => {
    const text = '@"borealis/srv/my plan.md" and';
    expect(mentionTokens(text)[0]).toMatchObject({ start: 0, end: 26, closed: true });
    expect(mentionTokenAt(text, 25)?.query).toBe('borealis/srv/my plan.md');
    expect(mentionTokenAt(text, 26)).toBeNull();
  });
});

describe('what a query asks for', () => {
  const ask = (q: string) => mentionAsk(q, [NOVA, BOREALIS]);
  it('tells computers, folders and sections apart', () => {
    expect(ask('pl')).toEqual({ at: 'all', words: 'pl' });
    expect(ask('src/ap')).toEqual({ at: 'own', dir: 'src/', words: 'ap' });
    expect(ask('/etc/ho')).toEqual({ at: 'files', computer: null, dir: 'etc/', words: 'ho' });
    expect(ask('Borealis/no')).toEqual({ at: 'computer', computer: BOREALIS, words: 'no' });
    expect(ask('borealis/srv/api/pl')).toEqual({ at: 'files', computer: BOREALIS, dir: 'srv/api/', words: 'pl' });
    expect(ask('borealis/notes:Road map')).toEqual({ at: 'section', computer: BOREALIS, section: 'notes', words: 'Road map' });
  });
  it('reads a folder called like a computer with "./" and refuses ".." and "~"', () => {
    expect(ask('./borealis/x')).toEqual({ at: 'own', dir: 'borealis/', words: 'x' });
    expect(ask('src/../../x')).toEqual({ at: 'outside' });
    expect(ask('~/x')).toEqual({ at: 'outside' });
  });
});

describe('what a pick writes', () => {
  it('is short in the own folder and names the computer elsewhere', () => {
    expect(mentionBody(file(NOVA, '/home/user/app/src/a.ts'), own)).toBe('src/a.ts');
    expect(mentionBody(file(NOVA, '/etc/hosts'), own)).toBe('/etc/hosts');
    expect(mentionBody(file(BOREALIS, '/srv/a.ts'), own)).toBe('borealis/srv/a.ts');
    expect(mentionBody(file(NOVA, '/home/user/app/borealis/a.ts'), own, [NOVA, BOREALIS])).toBe('./borealis/a.ts');
  });
  it('tells two computers of one name apart by the end of their id, and finds each again', () => {
    const twin = { id: `${'e'.repeat(12)}123456789abc`, name: 'Borealis' };
    const all = [NOVA, BOREALIS, twin];
    const body = mentionBody(file(twin, '/srv/a.ts'), own, all);
    expect(body).toBe('Borealis.123456789abc/srv/a.ts');
    expect(mentionAsk(body, all)).toMatchObject({ at: 'files', computer: twin });
    expect(mentionAsk(mentionBody(file(BOREALIS, '/srv/a.ts'), own, all), all)).toMatchObject({ at: 'files', computer: BOREALIS });
  });
  it('gives a second thing of the same words words of its own', () => {
    const known = new Map<string, Mention>([['@borealis/notes:Plan', { ...note, name: 'Plan' }]]);
    expect(mentionDistinct('borealis/notes:Plan', { ...note, name: 'Plan', id: 'n2' }, known)).toBe('borealis/notes:Plan (2)');
    expect(mentionDistinct('borealis/notes:Plan', { ...note, name: 'Plan' }, known)).toBe('borealis/notes:Plan');
  });
  it('is written as the thing\'s own name, and a second one of that name says its computer', () => {
    const [a, b] = [file(NOVA, '/srv/README.md'), file(BOREALIS, '/srv/README.md')];
    expect([mentionName(a), mentionName(file(NOVA, '/srv/a "b".md')), mentionName({ kind: 'computer', computer: NOVA, name: 'nova' })]).toEqual(['README.md', 'a b .md', 'nova']);
    const known = new Map<string, Mention>([['@README.md', a]]);
    expect(mentionDistinct('README.md', b, known)).toBe('README.md (borealis)');
    expect(mentionDistinct('README.md', file(NOVA, '/etc/README.md'), known)).toBe('README.md (2)');
  });
  it('keeps the sentence around it', () => {
    const pick = (draft: string, caret: number) => mentionPicked(draft, mentionTokenAt(draft, caret) as NonNullable<ReturnType<typeof mentionTokenAt>>, 'borealis', false).draft;
    expect(pick('(see @bo)', 8)).toBe('(see @borealis)');
    expect(pick('Check @"bo the logs', 10)).toBe('Check @borealis the logs');
    expect(pick('open @bo?', 8)).toBe('open @borealis?');
    expect(pick('请看@bo的计划，谢谢', 5)).toBe('请看@borealis 的计划，谢谢');
    expect(pick('look @bo,then rest', 8)).toBe('look @borealis,then rest');
    expect(pick('(see @bo)and more', 8)).toBe('(see @borealis)and more');
    expect(pick('compare @"bo with "old" one', 12)).toBe('compare @borealis with "old" one');
    expect(pick('see @boat now', 7)).toBe('see @borealis now');
  });
  it('leaves the mention before it alone when nothing stands between them', () => {
    const at = new Map<string, Mention>([['@a.md', file(NOVA, '/a.md')], ['@b.md', file(NOVA, '/b.md')], ['@a,b(1)&c.md', file(NOVA, '/a,b(1)&c.md')], ['@我的@文件.md', file(NOVA, '/我的@文件.md')]]);
    for (const text of ['比较@a.md、@b.md', '看@a.md的@b.md', '@a.md,@b.md', '(@a.md)(@b.md)']) expect(mentionsIn(text, at).map((m) => m.text), text).toEqual(['@a.md', '@b.md']);
    expect(mentionsIn('see @a,b(1)&c.md and @我的@文件.md.', at)).toHaveLength(2);
    expect(mentionTokenAt('@a.md,@b', 8, at.keys())).toMatchObject({ start: 6, query: 'b' });
    expect(mentionsIn('@a&b.md', new Map([['@a', file(NOVA, '/a')]]))).toEqual([]);
    expect(mentionsIn('@src/我的.md', new Map([['@src/', file(NOVA, '/src/')]]))).toEqual([]);
  });
  it('replaces the token and leaves one space, or stays inside while it goes on', () => {
    expect(mentionPicked('see @pl now', { start: 4, end: 7 }, 'plan.md', false)).toEqual({ draft: 'see @plan.md now', caret: 13 });
    const open = mentionPicked('@b', { start: 0, end: 2 }, 'borealis/my files/', true);
    expect(open.draft).toBe('@"borealis/my files/"');
    expect(mentionTokenAt(open.draft, open.caret)?.query).toBe('borealis/my files/');
  });
  it('goes whole with Backspace and with its chip', () => {
    expect(mentionErased('see @plan.md', 12, new Set(['@plan.md']))).toEqual({ draft: 'see ', caret: 4 });
    expect(mentionErased('see @other', 10, new Set(['@plan.md']))).toBeNull();
    expect(mentionRemoved('see @plan.md now', 16, '@plan.md', ['@plan.md'])).toEqual({ draft: 'see now', caret: 7 });
  });
  it('goes with its chip and leaves another whose name begins like it, and the caret at its words', () => {
    const both = ['@w/Dockerfile', '@w/Dockerfile(old)'];
    const draft = 'see @w/Dockerfile and @w/Dockerfile(old) please';
    expect(mentionRemoved(draft, draft.length - 3, '@w/Dockerfile', both)).toEqual({ draft: 'see and @w/Dockerfile(old) please', caret: 30 });
    expect(mentionRemoved(draft, 8, '@w/Dockerfile', both).caret).toBe(4);
    expect(mentionRemoved(draft, 2, '@w/Dockerfile', both).caret).toBe(2);
  });
});

describe('with the message', () => {
  const known = new Map<string, Mention>();
  for (const m of [file(BOREALIS, "/srv/it's a plan.md"), note, { kind: 'computer', computer: NOVA, name: 'nova' } as Mention]) known.set(mentionWritten(mentionBody(m, own)).text, m);
  const words = `Compare ${[...known.keys()].join(' and ')} please`;
  const list = mentionsIn(words, known);

  it('says the computer by its id and how each is read', () => {
    const sent = mentionsPacked(words, list);
    expect(list).toHaveLength(3);
    expect(sent).toContain(`-c ${BOREALIS.id}`);
    expect(sent).toContain("hoody files get '/srv/it'\\''s a plan.md'");
    expect(sent).toContain('--notebook-id nb1 --node-id n1');
  });
  it('comes apart into the same words and mentions, whatever stands after it', () => {
    const back = mentionsUnpacked(`${mentionsPacked(words, list)}\nmore`);
    expect(back.words).toBe(words);
    expect(back.list).toEqual(list);
    expect(back.rest).toBe('\nmore');
  });
  it('knows a mention by the sentence it ends, in its chips, its list and its words alike', () => {
    const plan = file(BOREALIS, '/plan.md');
    const at = new Map([['@borealis/plan.md', plan]]);
    for (const [before, after] of [['Did you read ', '?'], ['(', ')'], ['看', '。'], ['', ', then stop'], ['', '...'], ['看', '的内容']] as const) {
      const text = `${before}@borealis/plan.md${after}`;
      const m = mentionsIn(text, at);
      expect(m, text).toHaveLength(1);
      expect(mentionPieces(text, m)).toEqual([before, m[0], after].filter((x) => x !== ''));
    }
    for (const other of ['@borealis/plan.md.bak', '@borealis/plan.md/x', '@borealis/plan.mdx', '@borealis/plan.md-2']) expect(mentionsIn(other, at), other).toEqual([]);
  });
  it('leaves a message without mentions as it is', () => {
    expect(mentionsPacked('hello', [])).toBe('hello');
    expect(mentionsUnpacked('hello')).toEqual({ words: 'hello', list: [], rest: '' });
  });
  it('is said by its names in one line, and an ordinary message stays as it is', () => {
    const m: Mentioned = { ...file(BOREALIS, '/srv/a plan.md'), text: '@"borealis/srv/a plan.md"' };
    const said = mentionsSpoken(mentionsPacked('Read @"borealis/srv/a plan.md" now', [m]));
    expect(said).toBe(`Read ${m.name} now`);
    expect(mentionsSpoken('mail me@borealis/a')).toBe('mail me@borealis/a');
  });
  it('cuts the words at their mentions', () => {
    const m: Mentioned = { ...file(BOREALIS, '/a'), text: '@borealis/a' };
    expect(mentionPieces('x @borealis/a y', [m])).toEqual(['x ', m, ' y']);
  });
});

describe('the list', () => {
  const world = (more: Partial<MentionWorld> = {}): MentionWorld => ({
    own, computers: [{ ...NOVA, state: 'running' }, { ...BOREALIS, state: 'running' }, { id: 'c'.repeat(24), name: 'atlas', state: 'stopped', off: { why: 'Off' } }], recent: [],
    folder: (c, dir) => (c === NOVA.id && dir === '/home/user/app/' ? [{ name: 'src', dir: true }, { name: 'plan.md', dir: false }, { name: '.env', dir: false }] : 'reading'),
    things: (c, section) => (c === BOREALIS.id && section === 'notes' ? [{ id: 'n1', name: 'Launch plan', notebook: 'nb1' }] : 'reading'),
    home: () => '/home/user/', ...more,
  });
  const names = (q: string, w = world()) => mentionList(q, w, t).entries.map((e) => e.name);

  it('starts with the computers and the chat folder, hidden files only after a dot', () => {
    expect(names('')).toEqual(['src', 'plan.md', 'nova', 'borealis', 'atlas']);
    expect(names('.e')).toEqual(['.env']);
  });
  it('searches everything already here, while other computers are still read', () => {
    expect(names('plan')).toEqual(['plan.md', 'Launch plan']);
  });
  it('says that it still reads, not that nothing is there', () => {
    expect(mentionList('zzz', world(), t)).toMatchObject({ entries: [], busy: true, note: 'Reading…' });
  });
  it('asks for more than one letter, and never waits for a computer nobody asks', () => {
    expect(mentionList('z', world({ folder: () => [] }), t)).toMatchObject({ busy: false, note: 'Keep typing to search.' });
    const computers = Array.from({ length: 30 }, (_, i) => ({ id: String(i).padStart(24, '0'), name: `machine-${i}`, state: 'running' as const }));
    const w = world({ computers, own: null, things: (c) => (Number(c) < 20 ? [] : 'reading') });
    expect(mentionSearched('zz', computers)).toHaveLength(20);
    expect(mentionList('zzz', w, t)).toMatchObject({ busy: false, note: expect.stringContaining('first 20 computers') });
  });
  it('says when the other computers are missing, also beside the chat\'s own', () => {
    const only = [{ ...NOVA, state: 'running' as const }];
    expect(mentionList('', world({ computers: only, missing: 'failed' }), t)).toMatchObject({ busy: false, note: expect.stringContaining('couldn\'t be read') });
    expect(mentionList('zzz', world({ computers: only, missing: 'reading' }), t).busy).toBe(true);
    expect(mentionList('zzz', world({ computers: null }), t).busy).toBe(true);
  });
  it('does not wait for a computer that is not there', () => {
    const none = world({ own: null, computers: [] });
    expect(mentionList('/etc', none, t).busy).toBe(false);
    expect(mentionList('/etc', { ...none, missing: 'failed' }, t)).toMatchObject({ busy: false, note: expect.stringContaining('couldn\'t be read') });
    expect(mentionList('/etc', { ...none, missing: 'reading' }, t).busy).toBe(true);
  });
  it('offers nothing of the chat\'s own computer while that is off', () => {
    const off = [{ ...NOVA, state: 'stopped' as const, off: { why: 'Off' } }];
    expect(names('', world({ computers: off }))).toEqual(['nova']);
    expect(mentionList('src/', world({ computers: off }), t)).toMatchObject({ busy: false, entries: [{ off: { why: 'Off' } }] });
  });
  it('keeps a computer that can\'t be used in sight and opens nothing of it', () => {
    const l = mentionList('atlas/', world(), t);
    expect(l.entries).toHaveLength(1);
    expect(l.entries[0]).toMatchObject({ name: 'atlas', off: { why: 'Off' } });
    expect(l.entries[0]?.body).toBeUndefined();
  });
  it('leaves out what was used lately on a computer that is not in the list or can\'t be used', () => {
    const gone = { id: 'd'.repeat(24), name: 'elsewhere' };
    const l = names('', world({ recent: [file(gone, '/x.md'), file({ id: 'c'.repeat(24), name: 'atlas' }, '/y.md'), file(BOREALIS, '/z.md')] }));
    expect(l).toContain('z.md');
    expect(l).not.toContain('x.md');
    expect(l).not.toContain('y.md');
  });
  it('goes one step back at a time', () => {
    expect(mentionList('borealis/srv/api/', world({ folder: () => [] }), t).back).toBe('borealis/srv/');
    expect(mentionList('borealis/srv/', world({ folder: () => [] }), t).back).toBe('borealis/');
    expect(mentionList('borealis/', world(), t).back).toBe('');
    expect(mentionList('', world(), t).back).toBeNull();
    // A folder of the chat that is called like a computer: back stays in the chat's folder.
    expect(mentionList('./borealis/x/', world({ folder: () => [] }), t).back).toBe('./borealis/');
    expect(mentionList('src/kit/', world({ folder: () => [] }), t).back).toBe('src/');
  });
  it('draws a folder of 5,000 entries on 60 computers in under 100 ms', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ name: `file-${i}.md`, dir: false }));
    const computers = Array.from({ length: 60 }, (_, i) => ({ id: String(i).padStart(24, '0'), name: `machine-${i}`, state: 'running' as const }));
    const w = world({ computers, own: { id: computers[0]?.id as string, folder: '/srv' }, folder: () => many, things: () => many.slice(0, 200).map((f, i) => ({ id: String(i), name: f.name })) });
    // Processor time, the best of a few: a machine busy with other work makes the clock's reading long.
    const times = Array.from({ length: 5 }, () => { const from = process.cpuUsage(); mentionList('file-49', w, t); const used = process.cpuUsage(from); return (used.user + used.system) / 1000; });
    expect(Math.min(...times)).toBeLessThan(100);
    expect(mentionList('file-49', w, t).entries.length).toBeLessThanOrEqual(60);
  });
  it('of a computer has its files first and the whole of it last; the folders of the system only once a letter is typed', () => {
    const w = world({ folder: () => [{ name: 'etc', dir: true }] });
    expect(names('borealis/', w)).toEqual(['Files', 'Notes', 'Programs', 'Terminals', 'The whole computer']);
    expect(names('borealis/et', w)).toEqual(['etc']);
  });
  it('puts the own computer and the last used ones before the rest of many', () => {
    const computers = Array.from({ length: 30 }, (_, i) => ({ id: String(i).padStart(24, '0'), name: `machine-${i}`, state: 'running' as const }));
    const used = computers[20] as (typeof computers)[number];
    const l = mentionList('', world({ computers, own: { id: computers[0]?.id as string }, recent: [file(used, '/z.md')] }), t).entries;
    expect(l.map((e) => e.name).slice(0, 4)).toEqual(['z.md', 'machine-0', 'machine-20', 'machine-1']);
    expect(l[3]?.group).toBe('The other 28 computers');
  });
  it('asks the host only for what the query needs', () => {
    expect(mentionWants('borealis/srv/pl', world())).toMatchObject({ folder: { computer: BOREALIS.id, dir: '/srv/' }, things: null });
    expect(mentionWants('borealis/notes:x', world())).toMatchObject({ folder: null, things: { computer: BOREALIS.id, section: 'notes' } });
  });
  it('ranks a name that begins with the words first', () => {
    expect([mentionRank('plan.md', 'pl'), mentionRank('my-plan.md', 'pl'), mentionRank('applause', 'pl'), mentionRank('x', 'pl')]).toEqual([0, 1, 2, null]);
  });
  it('puts the name that is exactly the words first, before a folder that only begins with them', () => {
    const w = world({ own: { id: BOREALIS.id, folder: '/srv' }, folder: () => [{ name: 'app-old', dir: true }, { name: 'app', dir: false }] });
    expect(mentionList('app', w, t).entries.filter((e) => e.name.startsWith('app')).map((e) => e.name)).toEqual(['app', 'app-old']);
  });
  it('says the folder of a file used lately, not its whole path', () => {
    const w = world({ recent: [file(BOREALIS, '/srv/api/plan 2.md')] });
    expect(mentionList('', w, t).entries.find((e) => e.name === 'plan 2.md')?.line).toBe('/srv/api');
  });
});
