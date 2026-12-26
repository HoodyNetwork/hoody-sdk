// The list of the person's own themes in the settings (parts/MyThemes.tsx), over the transport: what a row says, using,
// renaming, deleting with the way back, a file in and out, and what a person reads when something went wrong.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hubThemes, keepTheme, startHubThemes, themeToFile } from '@core/hubThemes';
import { registerThemeApply, type PickResult } from '@core/themeApply';
import { dashboardExamples } from '@kit/theme/v3/examples';
import { boot, calls, onFetch, R1, settle, type Call, type Reply } from '@core/test/env';
import { MyThemes } from './parts/MyThemes';
import strings from './parts/myThemes.strings.en.json';

const LIST = 'hoody.hub-themes';
let vault: Map<string, { value: string; etag: string }>;
let first: ((c: Call) => Reply | undefined) | null;
let n = 0;
function answer(c: Call): Reply {
  const own = first?.(c);
  if (own) return own;
  const key = /\/vault\/keys\/([^/?]+)/.exec(c.url)?.[1];
  if (!key) return c.url.includes('/vault/keys') ? { status: 200, body: { data: [...vault.keys()].map((k) => ({ key: k })) } } : { status: 200, body: { data: {} } };
  const had = vault.get(key);
  if (c.method === 'GET') return had ? { status: 200, body: { data: { key, value: had.value, created_at: 'x', updated_at: 'x' } }, headers: { etag: had.etag } } : { status: 200, body: { data: { key, value: null, created_at: null, updated_at: null } } };
  if (c.method === 'DELETE') return vault.delete(key) ? { status: 200, body: {} } : { status: 404, body: {} };
  if (c.headers['if-none-match'] === '*' ? had : c.headers['if-match'] !== had?.etag) return { status: 412, body: { error: 'PRECONDITION_FAILED' } };
  vault.set(key, { value: c.body.value, etag: `"v${++n}"` });
  return { status: 200, body: { data: { key, value: c.body.value } }, headers: { etag: `"v${n}"` } };
}
const keep = async (name: string, place: 'home' | 'beside' = 'beside', draft = false): Promise<string> => {
  const r = await keepTheme({ name, place, draft, document: dashboardExamples()[0]!.doc, connections: {} });
  if (!r.ok) throw new Error(r.why);
  return r.id;
};
const step = async (what: () => unknown): Promise<void> => { await act(async () => { await what(); await settle(); }); };
const row = (id: string): HTMLElement => document.querySelector<HTMLElement>(`[data-own-theme="${id}"]`)!;
const press = (within1: HTMLElement, name: string) => step(() => fireEvent.click(within(within1).getByRole('button', { name })));
const choose = async (id: string, item: string): Promise<void> => {
  await step(() => fireEvent.click(within(row(id)).getByRole('button', { name: /^More for/ })));
  await step(() => fireEvent.click(screen.getByRole('menuitem', { name: new RegExp(`^${item}`) })));
};

const GONE = { word: 'own:abcd1234', why: 'missing' } as const;
const pick = vi.fn(async (): Promise<PickResult> => 'on');
let offs: Array<() => void>;
beforeEach(async () => {
  vi.stubGlobal('__HUB_DESIGNER__', true);
  vault = new Map();
  first = null;
  pick.mockClear();
  boot({ realm: R1 });
  onFetch(answer);
  offs = [startHubThemes(), registerThemeApply({ preview: () => ({ end() {}, live: false }), keep: async () => 'failed', pick })];
  await settle();
});
afterEach(() => {
  cleanup();
  for (const off of offs) off();
  vi.unstubAllGlobals();
});

it('without the switch it draws nothing', () => {
  vi.stubGlobal('__HUB_DESIGNER__', false);
  expect(render(<MyThemes />).container).toBeEmptyDOMElement();
});
it('none yet: says so, and a file can be added', async () => {
  render(<MyThemes />);
  expect(screen.getByText(strings.none)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: strings.add })).toBeEnabled();
});

describe('a row', () => {
  it('says where it is shown; Use is there for one in place of Home and for a draft', async () => {
    const side = await keep('Shop');
    const home = await keep('Calm', 'home');
    const draft = await keep('Idea', 'beside', true);
    render(<MyThemes />);
    expect(row(side)).toHaveTextContent('Shop' + strings['place.beside']);
    expect(within(row(side)).queryByRole('button', { name: strings.use })).toBeNull();
    expect(row(draft)).toHaveTextContent(strings.draft);
    await press(row(draft), strings.use);
    expect(row(draft)).not.toHaveTextContent(strings.draft);
    expect(pick).not.toHaveBeenCalled();
    await press(row(home), strings.use);
    expect(pick).toHaveBeenCalledWith(`own:${home}`);
  });
  it('renamed; a name that is taken is said at the field and nothing is lost', async () => {
    await keep('Shop');
    const id = await keep('Wall');
    render(<MyThemes />);
    await choose(id, strings.rename);
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: strings.name });
    expect(screen.getByRole('button', { name: strings.save })).toHaveAttribute('form', field.closest('form')!.id);
    const saveAs = async (value: string) => {
      await step(() => fireEvent.change(field, { target: { value } }));
      await step(() => fireEvent.submit(field.closest('form')!)); // the test's browser submits no form from a button outside it
    };
    await saveAs('shop');
    expect(screen.getByText(strings['err.name'])).toBeInTheDocument();
    await step(() => fireEvent.change(field, { target: { value: 'x'.repeat(40) } }));
    expect(field.value).toHaveLength(32);
    await saveAs('Office');
    expect(row(id)).toHaveTextContent('Office');
  });
  it('deleted without a question, brought back; for good only after one', async () => {
    const id = await keep('Shop');
    render(<MyThemes />);
    await choose(id, strings.delete);
    expect(row(id)).toBeNull();
    const gone = () => document.querySelector<HTMLElement>(`[data-own-theme-deleted="${id}"]`)!;
    await press(gone(), strings.back);
    expect(row(id)).toHaveTextContent('Shop');
    await choose(id, strings.delete);
    await press(gone(), strings.forGood);
    expect(vault.has(`hoody.hub-theme.${id}`)).toBe(true);
    await step(() => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings.forGood })));
    expect(vault.has(`hoody.hub-theme.${id}`)).toBe(false);
    expect(hubThemes().list!.entries).toEqual([]);
  });
  it('undo without a version before: says so', async () => {
    const id = await keep('Shop');
    render(<MyThemes />);
    await choose(id, strings.undo);
    expect(screen.getByText(strings['err.noBefore'])).toBeInTheDocument();
  });
});

describe('a file', () => {
  const add = (text: string) => step(() => fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [new File([text], 'x.json')] } }));
  it('out and in again: the same look as a draft', async () => {
    const id = await keep('Shop');
    const f = await themeToFile({ id, name: 'Shop', place: 'beside' });
    if (!f.ok) throw new Error(f.why);
    expect(f.name).toBe('Shop.hoody-theme.json');
    render(<MyThemes />);
    await add(f.text);
    expect(hubThemes().list!.entries).toMatchObject([{ name: 'Shop', draft: false }, { name: 'Shop 2', draft: true }]);
  });
  it('that is none: says so, and nothing is written', async () => {
    render(<MyThemes />);
    calls.length = 0;
    await add('{"a":1}');
    expect(screen.getByText(strings['err.fileKind'])).toBeInTheDocument();
    expect(calls.filter((c) => c.method !== 'GET')).toEqual([]);
  });
});

describe('when something is wrong', () => {
  it('no room: what to do about it', async () => {
    const id = await keep('Shop');
    render(<MyThemes />);
    first = (c) => (c.method === 'PUT' ? { status: 400, body: { error: 'VAULT_LIMIT_EXCEEDED' } } : undefined);
    await choose(id, strings.delete);
    expect(screen.getByText(strings['err.room'])).toBeInTheDocument();
    expect(row(id)).not.toBeNull();
  });
  it('a switch that was not saved, and an answer that never came: both said, the second with Check again', async () => {
    const id = await keep('Calm', 'home');
    render(<MyThemes />);
    pick.mockResolvedValueOnce('failed');
    await press(row(id), strings.use);
    expect(screen.getByText(strings['err.failed'])).toBeInTheDocument();
    let puts = 0;
    first = (c) => (c.method === 'PUT' ? (puts++, { status: 503, body: {} }) : undefined);
    await choose(id, strings.delete);
    expect(screen.getByText(strings['err.unknown'])).toBeInTheDocument();
    const sent = puts;
    await step(() => fireEvent.click(screen.getByRole('button', { name: 'Check again' })));
    expect(puts).toBe(sent);
    expect(row(id)).not.toBeNull();
  });
  it('the one that is on is gone: the reason is said although it has no row', async () => {
    offs.push(registerThemeApply({ preview: () => ({ end() {}, live: false }), keep: async () => 'failed', on: () => GONE }));
    render(<MyThemes />);
    expect(screen.getByText(strings['why.missing'])).toBeInTheDocument();
  });
  it('a list that cannot be read: repaired from the themes that are still there', async () => {
    const id = await keep('Shop');
    vault.set(LIST, { value: 'nonsense', etag: '"x"' });
    offs[0]!();
    offs[0] = startHubThemes();
    await settle();
    render(<MyThemes />);
    expect(screen.getByText(strings['state.broken'])).toBeInTheDocument();
    await step(() => fireEvent.click(screen.getByRole('button', { name: strings.repair })));
    expect(row(id)).toHaveTextContent('Shop');
  });
});
