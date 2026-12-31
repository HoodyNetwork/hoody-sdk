// What Notes tells about an open tab, checked (aware.ts), and what the agent is told about the page.
import { describe, expect, it, vi } from 'vitest';
import { ASK_MAX_TEXT, agentStartText } from '@kit/ask';
import { aboutContext, aboutLabel } from '@kit/askAbout.pure';
import { lastUsed, nextViews, nodeOf, pageContext, partOf, viewEvent, viewLabel, type NoteSelection, type NoteView, type NoteViewEvent } from './aware';
import { hasFeature, noteUrl } from './logic';
import { routes } from './routes';

const h = vi.hoisted(() => ({ input: null as null | { query: Record<string, string>; idleMs?: number; onEvent: (n: string, d: string) => void; onState: (s: unknown) => void }, closed: 0 }));
vi.mock('@core', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  resumableStream: (_route: unknown, input: never) => { h.input = input; return { close: () => { h.closed++; }, cursor: () => ({}) }; },
}));
const { coreApi } = await import('./coreApi');

const C = 'c'.repeat(24), NB = 'b'.repeat(24), PAGE = 'e'.repeat(26), HOST = 'f'.repeat(26), BLOCK = 'a1'.repeat(13);
const wire = (o: Record<string, unknown> = {}) => ({ viewId: 'view-0000000000000001', label: 'hub-1', nodeId: PAGE, hostNodeId: null, selection: null, revision: '7', saved: true, visible: true, focused: true, userId: 'u', usedAt: '2026-12-27T10:00:00.000Z', ...o });
const changed = (o: Record<string, unknown> = {}): NoteView => (viewEvent('view.changed', JSON.stringify(wire(o))) as Extract<NoteViewEvent, { k: 'changed' }>).view;

/** The characters a page and its selection take of a message, with the longest title. */
const cost = (context: string): number =>
  [...agentStartText('x', aboutContext(`${C}~${PAGE}`, [context], 'selected part'), { contextLabel: aboutLabel('x'.repeat(120), 'selected part') })!].length;

describe('viewEvent', () => {
  it('reads the three events of the stream', () => {
    expect(viewEvent('views.snapshot', JSON.stringify({ views: [wire()] }))).toMatchObject({ k: 'snapshot', views: [{ nodeId: PAGE, focused: true, revision: '7' }] });
    expect(viewEvent('view.closed', JSON.stringify({ viewId: 'view-0000000000000001' }))).toEqual({ k: 'closed', viewId: 'view-0000000000000001' });
    expect(JSON.stringify(changed({ hostNodeId: HOST })), 'the page around it is not taken').not.toContain(HOST);
  });
  it('an unknown event, a body that is no JSON or not a view is nothing', () => {
    expect(viewEvent('view.renamed', JSON.stringify(wire()))).toBeNull();
    expect(viewEvent('view.changed', '{')).toBeNull();
    expect(viewEvent('view.changed', '[]')).toBeNull();
    expect(viewEvent('views.snapshot', '{}')).toBeNull();
  });
  it('a caret alone is no selection, and a kind it does not know is none either; a block may have any id, a page may not', () => {
    expect(changed({ selection: { type: 'caret', blockId: BLOCK } }).selection).toBeNull();
    expect(changed({ selection: { type: 'later' } }).selection).toBeNull();
    expect(changed({ selection: { type: 'blocks', blockIds: [] } }).selection).toBeNull();
    expect(changed({ selection: { type: 'blocks', blockIds: [BLOCK, 'any id'] } }).selection).toEqual({ type: 'blocks', ids: [BLOCK, 'any id'], more: false });
    expect(changed({ nodeId: '$(id)' }).nodeId).toBeNull();
  });
});

describe('the tab the person used last', () => {
  it('follows changes, a frame that loads again, a closed tab and a lost stream', () => {
    let v = nextViews([], { k: 'snapshot', views: [changed()] });
    v = nextViews(v, { k: 'changed', view: changed({ nodeId: HOST }) });
    expect(v).toHaveLength(1);
    expect(lastUsed(v)?.nodeId).toBe(HOST);
    v = nextViews(v, { k: 'changed', view: changed({ viewId: 'view-0000000000000002', usedAt: '2026-12-27T11:00:00.000Z' }) });
    expect(lastUsed(v)?.nodeId).toBe(PAGE);
    v = nextViews(v, { k: 'closed', viewId: 'view-0000000000000002' });
    expect(lastUsed(v)?.nodeId).toBe(HOST);
    expect(lastUsed(nextViews(v, { k: 'lost' }))).toBeNull();
  });
});

describe('pageContext', () => {
  const ctx = (selection: NoteSelection | null = null, o: Partial<Parameters<typeof pageContext>[0]> = {}) =>
    pageContext({ computer: C, notebook: NB, role: 'owner', id: PAGE, type: 'page', view: { ...changed(), selection }, ...o })!;
  const at = `--notebook-id ${NB} --node-id ${PAGE}`;
  it('names the page and the finished command that reads it, for when the message is about it; without a selection no revision', () => {
    expect(ctx()).toContain(`Command to read it, if the message is about it: hoody --computer ${C} notes document get ${at} --format md`);
    expect(ctx()).not.toMatch(/revision/);
  });
  it('each kind gets the commands that read it; one that is not read yet, or unknown, the one that works for every kind', () => {
    const doc = `notes document get ${at} --format md`, node = `notes nodes get ${at} -o json`;
    const commands = (type: string | null) => ctx(null, { type }).split('\n')[1]!.replaceAll(`hoody --computer ${C} `, '').replace(/^Command to read it, if the message is about it: /, '');
    expect(commands('page')).toBe(doc);
    expect(commands('record')).toBe(`${doc} (its text), ${node} (its fields)`);
    expect(commands('database')).toBe(`notes records list --notebook-id ${NB} --database-id ${PAGE} -o json (its records), ${node} (its fields)`);
    expect(commands('folder')).toBe(`notes nodes children list ${at} -o json`);
    expect(commands('section')).toBe(`notes nodes children list ${at} -o json`);
    expect(commands('file')).toBe(`${node} (what it is), notes files download --notebook-id ${NB} --file-id ${PAGE} --out-file FILE (the file itself)`);
    expect(commands('channel')).toBe(node);
    expect(commands(null)).toBe(node);
    expect(ctx(null, { type: null })).toContain('It is an item in Hoody Notes');
  });
  it('a selection: where it is and how places are counted, at which revision, and the command that reads those blocks', () => {
    const one = ctx({ type: 'text', from: BLOCK, fromAt: 3, to: BLOCK, toAt: 9 });
    expect(one).toContain(`block ${BLOCK} from offset 3 to 9`);
    expect(one).toContain('Offsets count UTF-16 units; a line break is one, a mention none.');
    expect(one).toContain(`--block-ids ${BLOCK} --format json`);
    expect(one).toContain('Selected at revision 7.');
    expect(ctx({ type: 'text', from: BLOCK, fromAt: 3, to: 'b2', toAt: 1 })).toContain('to block b2, offset 1, with every block between them');
    expect(ctx({ type: 'all' })).toContain('Selected: the whole page.');
    expect(ctx({ type: 'cells', table: 't1', ids: ['c1', 'c2'], more: false })).toContain('Selected cells of table t1: 2. Command to read them:');
    expect(ctx({ type: 'all' }, { type: null }), 'text selected before the type is read').toContain('Selected: the whole page.');
    expect(ctx({ type: 'all' }, { type: 'database' })).not.toContain('Selected');
  });
  it('block ids that no command can carry are named whole in quotes, and the whole page is read', () => {
    const odd = 'a; rm "x"', long = 'k'.repeat(200);
    const text = ctx({ type: 'text', from: odd, fromAt: 0, to: odd, toAt: 2 });
    expect(text).toContain(`block "a; rm \\"x\\"" from offset 0 to 2.`);
    expect(text).toContain(`Command to read the page with its block ids: hoody --computer ${C} notes document get ${at} --format json`);
    const some = ctx({ type: 'blocks', ids: [BLOCK, long], more: false });
    expect(some).toContain(`Selected blocks: 2. Block ids: ${BLOCK}, "${long}". Command to read the page`);
    for (const c of [text, some]) expect(c).not.toContain('--block-ids');
  });
  it('block ids too long to be told whole, as they are written there: none is cut, and it says that the place is not given', () => {
    const long = 'k'.repeat(2000), escaped = '\u0001'.repeat(80);
    const all: NoteSelection[] = [
      { type: 'text', from: long, fromAt: 0, to: long, toAt: 2 },
      { type: 'text', from: BLOCK, fromAt: 0, to: long, toAt: 2 },
      { type: 'blocks', ids: Array.from({ length: 20 }, () => escaped), more: false },
      { type: 'cells', table: long, ids: ['c1'], more: false },
    ];
    for (const s of all) {
      const context = ctx(s);
      expect(context).toMatch(/Something is selected \((text|blocks|cells)\), but where it is cannot be given: the ids of its blocks are too long\. Command to read the page/);
      expect(context).not.toMatch(/kkk|u0001/);
      expect(cost(context)).toBeLessThan(ASK_MAX_TEXT * 0.75);
    }
  });
  it('changes not saved yet are said, whatever is known of the revision', () => {
    const unsaved = (o: Record<string, unknown>, s: NoteSelection | null) => ctx(null, { view: { ...changed({ saved: false, ...o }), selection: s } });
    for (const c of [unsaved({}, null), unsaved({ revision: null }, { type: 'all' }), unsaved({}, { type: 'all' })]) expect(c).toContain('changes that are not saved yet');
    expect(ctx({ type: 'all' })).not.toContain('not saved');
  });
  it('a hundred selected blocks: the first twenty are named, and it says so; the message keeps room for words', () => {
    const c = ctx({ type: 'blocks', ids: Array.from({ length: 100 }, (_, i) => 'a'.repeat(23) + String(i).padStart(3, '0')), more: true });
    expect(c).toContain('Selected blocks: 100 or more. Named here are the first 20.');
    expect(c.match(/a{23}\d{3}/g)).toHaveLength(20);
    const odd = ctx({ type: 'blocks', ids: Array.from({ length: 100 }, (_, i) => ' '.repeat(80) + i), more: true });
    for (const context of [c, odd]) expect(cost(context)).toBeLessThan(ASK_MAX_TEXT * 0.75);
  });
  it('a guest is offered no change; anyone else only the change the message asks for', () => {
    expect(ctx(null, { role: 'guest' })).toContain('do not offer to change it');
    expect(ctx()).toContain('Change the page only when the message asks for it');
  });
  it('an id that no command can carry gives no page at all', () => {
    expect(ctx(null, { notebook: "b2c3'$(id)" }) as string | null).toBeNull();
  });
});

describe('small readings', () => {
  it('the tag\'s word for a selection', () => {
    expect([partOf(null), partOf({ type: 'all' }), partOf({ type: 'blocks', ids: ['a'], more: false })]).toEqual([null, 'text', 'blocks']);
  });
  it('a node\'s type and name', () => {
    expect(nodeOf({ type: 'database', name: ' Tasks\n' })).toEqual({ type: 'database', title: 'Tasks' });
    expect(nodeOf({ name: 'x' })).toBeNull();
  });
  it('only a Notes that lists views tells what is open', () => {
    expect(hasFeature({ service: 'hoody-notes', features: ['recent', 'views'] }, 'views')).toBe(true);
    expect(hasFeature({ service: 'hoody-notes', features: ['recent'] }, 'views')).toBe(false);
  });
  it('the frame\'s address carries the label, and nothing new without one', () => {
    const label = viewLabel([1, 2, 3, 4, 5, 6, 7, 255]);
    expect(label).toBe('hub-01020304050607ff');
    const u = noteUrl('https://h.example.test/', 'a'.repeat(24), PAGE, true, label)!;
    expect(new URL(u).searchParams.get('view')).toBe(label);
    expect(noteUrl('https://h.example.test/', 'a'.repeat(24), PAGE, true, null)).toMatch(/\?sidebar=hidden$/);
    expect(routes.views.guard?.({ query: { label } } as never)).toBe(true);
    expect(routes.views.guard?.({ query: {} } as never)).toBe(false);
  });
});

describe('coreApi.views', () => {
  it('asks for its own label alone, hands on what it understands and says when there is no live word', () => {
    const got: NoteViewEvent[] = [];
    const close = coreApi().views!({ id: C, projectId: 'p', name: 'box', state: 'running' }, NB, 'hub-1', (e) => got.push(e));
    expect(h.input?.query).toEqual({ label: 'hub-1' });
    h.input?.onState({ state: 'open' });
    h.input?.onEvent('views.snapshot', JSON.stringify({ views: [wire()] }));
    h.input?.onEvent('something', '{}');
    h.input?.onState({ state: 'reconnecting', attempt: 1, inMs: 1000, cause: 'network' });
    h.input?.onState({ state: 'paused', reason: 'hidden' });
    h.input?.onState({ state: 'connecting' });
    h.input?.onState({ state: 'closed', reason: 'denied', status: 403 });
    expect(got.map((e) => e.k)).toEqual(['snapshot', 'lost', 'lost', 'lost', 'refused']);
    // Notes sends a sign of life every 15 s: three missed in a row is a dead connection.
    expect(h.input?.idleMs).toBe(45_000);
    close();
    expect(h.closed).toBe(1);
  });
});
