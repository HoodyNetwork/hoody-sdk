// drawn: what is typed stands in the fields of the open page, which is taken down and drawn anew at the script's new place
// Vitest (Scripts): Rename or move loses nothing a person typed and did not save. It is not sent over anything unsaved or a question
// still out. A move whose answer was lost and that is found later never turns the page: a line says where the script is, with Open.
// Replaced: the window itself (its answers come at buttons), the store's word on a question, and the list (the script at either place).
import { act, cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const world = vi.hoisted(() => ({ moved: false, asked: false, loading: false, subs: new Set<() => void>() }));
vi.mock('./writer', async (orig) => ({ ...(await orig<Record<string, unknown>>()), askStoredFor: () => world.asked, openRun: () => world.asked }));
vi.mock('./data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const { useMemo, useSyncExternalStore } = await import('react');
  const { toItems } = await import('./logic');
  type Comp = { rows: { path: string }[] };
  type Over = { data?: { computers: Comp[] }; items?: unknown[] };
  const useReal = real.useOverview as (n?: number) => Over;
  const useFile = real.useFile as (id: string) => unknown;
  return {
    ...real,
    useOverview: (n?: number) => {
      const o = useReal(n);
      const moved = useSyncExternalStore((f) => { world.subs.add(f); return () => { world.subs.delete(f); }; }, () => world.moved);
      const changed = useMemo(() => {
        if ((!moved && !world.loading) || !o.data) return null;
        const computers = o.data.computers.map((c) => ({
          ...c,
          ...(world.loading ? { agent: { templates: true, writer: false, writerWhy: 'loading', guardedDelete: true } } : {}),
          rows: c.rows.map((r) => (moved && r.path === 'default/1/weather.ts' ? { ...r, path: 'default/1/sky.ts' } : r)),
        }));
        return { data: { computers }, items: toItems(computers as never) };
      }, [o.data, moved]);
      return changed ? { ...o, ...changed } : o;
    },
    // The same file, read at its new place.
    useFile: (id: string) => useFile(id === 'atlas.00a1~sky.ts' ? 'atlas.00a1~weather.ts' : id),
  };
});
vi.mock('./parts/MoveScript', () => ({
  MoveScript: ({ unsaved, onSend, onMoved, onFound }: { unsaved: boolean; onSend?: (to: string) => void; onMoved: (to: string) => void; onFound: (to: string) => void }) => (
    <div>
      <p>{unsaved ? 'save first' : 'can be sent'}</p>
      <button type="button" onClick={() => onSend?.('default/1/sky.ts')}>send</button>
      <button type="button" onClick={() => onMoved('default/1/sky.ts')}>answered</button>
      <button type="button" onClick={() => onFound('default/1/sky.ts')}>found by check</button>
    </div>
  ),
}));

import { itemKey } from './logic';
import page from './page';
import { moveForm, type TestForms } from './parts/TestTab';
import { moveDraft, type DraftStore } from './parts/useEditor';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60000 });
const SLOW = { timeout: 20000 };
const OLD = 'atlas.00a1~weather.ts';
const NEW = 'atlas.00a1~sky.ts';
const OTHER = 'atlas.00a1~health.ts';
const NOW_AT = strings['move.nowAt'].replace('{{route}}', '/sky');
const code = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: strings['code.label'] }, SLOW);
const limit = () => screen.findByRole<HTMLInputElement>('textbox', { name: strings['magic.f.timeout'] }, SLOW);
const address = () => screen.findByRole<HTMLInputElement>('textbox', { name: strings['test.address'] }, SLOW);
const wait = async () => { for (let i = 0; i < 10; i++) await new Promise((res) => setTimeout(res, 0)); };
const list = () => act(async () => { world.moved = true; world.subs.forEach((f) => f()); await wait(); });
const press = (name: string) => act(async () => { screen.getByRole('button', { name }).click(); await wait(); });
const line = () => screen.findByText(NOW_AT, { exact: false }, SLOW);

async function open(tab: string) {
  const r = await renderPage(page, { path: `/scripts?sel=${OLD}&tab=${tab}` });
  const go = (href: string) => act(async () => { void r.router.navigate({ href } as never); await wait(); });
  const at = () => r.router.state.location.search as { sel?: string; win?: string };
  const rename = (on = tab) => go(`/scripts?sel=${OLD}&tab=${on}&win=rename`);
  const close = (on = tab) => go(`/scripts?sel=${OLD}&tab=${on}`);
  /** The move is sent, its answer is lost and the window is closed. */
  const lose = async () => { await rename(); await press('send'); await close(); };
  return { at, go, rename, close, lose };
}
async function typeCode() {
  const box = await code();
  await waitFor(() => expect(box.readOnly).toBe(false), SLOW);
  await userEvent.type(box, '// mine\n', { initialSelectionStart: 0, initialSelectionEnd: 0 });
}
const mine = () => waitFor(async () => expect((await code()).value).toMatch(/^\/\/ mine\n/), SLOW);

beforeEach(() => { world.moved = false; world.asked = false; world.loading = false; });
afterEach(cleanup);

describe('a move is not sent over', () => {
  it('a changed setting', async () => {
    const { rename } = await open('settings');
    await limit();
    await rename();
    expect(screen.getByText('can be sent')).toBeTruthy();
    await userEvent.type(await limit(), '45s');
    expect(screen.getByText('save first')).toBeTruthy();
  });

  it('a question still waiting for its answer, with the assistant closed: the line under the code leads back to it', async () => {
    world.asked = true;
    const { rename } = await open('code');
    await code();
    await rename();
    expect(screen.getByText('save first')).toBeTruthy();
    expect(screen.getByText(strings['bench.askWaiting'])).toBeTruthy();
  });

  it.each([[true, 'save first'], [false, 'can be sent']])('while the agent is still being read, with a question stored: %s', async (asked, says) => {
    world.loading = true;
    world.asked = asked;
    const { rename } = await open('code');
    await code();
    await rename();
    expect(screen.getByText(says)).toBeTruthy();
  });

  it('words for the assistant', async () => {
    const { rename } = await open('code');
    await code();
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(strings['ai.ask'].replace('?', '\\?')) }, SLOW));
    await userEvent.type(await screen.findByRole('textbox', { name: strings['ai.ask'] }, SLOW), 'say it in Celsius');
    await rename();
    expect(screen.getByText('save first')).toBeTruthy();
  });
});

it('answered at once, the page goes to the new place and the Test request goes along', async () => {
  const { at, rename } = await open('test');
  expect((await address()).value).toBe('/weather');
  await userEvent.type(await address(), '?city=Oslo');
  await rename();
  await press('send');
  await press('answered');
  await list();
  await waitFor(() => expect(at().sel).toBe(NEW), SLOW);
  expect(at().win).toBeUndefined();
  await waitFor(async () => expect((await address()).value).toBe('/sky?city=Oslo'), SLOW);
  expect(screen.queryByText(NOW_AT, { exact: false })).toBeNull();
});

describe('a move found later never turns the page', () => {
  it.each(['Check again', 'the list'])('by %s: the line says where it is, and Open takes the code along, still not saved', async (by) => {
    const { at, rename, lose } = await open('code');
    await lose();
    await typeCode();
    if (by === 'Check again') { await rename(); await press('found by check'); }
    await list();
    await line();
    expect(at()).toMatchObject({ sel: OLD });
    expect(at().win).toBeUndefined();
    await mine();
    await press(strings['menu.open']);
    await waitFor(() => expect(at().sel).toBe(NEW), SLOW);
    await mine();
    expect(screen.getAllByText(strings['code.save']).length).toBeGreaterThan(0);
  });

  it('a question still out is said first, with the way back to it, and Open once it is read or closed', async () => {
    world.asked = true;
    const { at, lose } = await open('code');
    await code();
    await lose();
    await list();
    expect((await line()).textContent).toBe(`${strings['move.asked']} ${NOW_AT}`);
    expect(screen.queryByRole('button', { name: strings['menu.open'] })).toBeNull();
    world.asked = false;
    await userEvent.click(screen.getAllByRole('button', { name: strings['bench.askWaiting'] })[0]!);
    await screen.findByRole('textbox', { name: strings['ai.ask'] }, SLOW);
    expect(at().sel).toBe(OLD);
    expect((await line()).textContent).toBe(NOW_AT);
    expect(screen.getByRole('button', { name: strings['menu.open'] })).toBeTruthy();
  });

  it('over a changed setting Open asks first', async () => {
    const { at, lose } = await open('settings');
    await limit();
    await lose();
    await userEvent.type(await limit(), '45s');
    await list();
    await line();
    expect((await limit()).value).toContain('45s');
    await press(strings['menu.open']);
    expect(await screen.findByRole('alertdialog', undefined, SLOW)).toBeTruthy();
    expect(at().sel).toBe(OLD);
  });

  it.each(['Open', 'another tab'])('a secret typed meanwhile is not saved under the old name, and %s asks first', async (way) => {
    const { at, lose, close } = await open('settings');
    await limit();
    await lose();
    await userEvent.click(screen.getByRole('button', { name: strings['secrets.add'] }));
    await userEvent.type(screen.getByRole('textbox', { name: strings['secrets.name'] }), 'TOKEN');
    await userEvent.type(screen.getByLabelText(strings['secrets.value']), 'abc');
    const save = () => screen.getByRole('button', { name: strings['secrets.save'] });
    expect(save()).toBeEnabled();
    await list();
    expect(save()).toBeDisabled();
    if (way === 'Open') await press(strings['menu.open']);
    else await close('code');
    expect(await screen.findByRole('alertdialog', undefined, SLOW)).toBeTruthy();
    expect(at().sel).toBe(OLD);
  });

  it('with another script open by then the page stays there, and the new place opened from the list has the code', async () => {
    const { at, lose, go } = await open('code');
    await lose();
    await typeCode();
    await go(`/scripts?sel=${OTHER}&tab=code`);
    await list();
    expect(at().sel).toBe(OTHER);
    await go(`/scripts?sel=${NEW}&tab=code`);
    await mine();
  });

  it('the old address opened again says where the script is, and Open takes the code along', async () => {
    const { at, lose, go } = await open('code');
    await lose();
    await typeCode();
    await go(`/scripts?sel=${OTHER}&tab=code`);
    await list();
    await go(`/scripts?sel=${OLD}&tab=code`);
    await line();
    expect(at().sel).toBe(OLD);
    await press(strings['menu.open']);
    await waitFor(() => expect(at().sel).toBe(NEW), SLOW);
    await go(`/scripts?sel=${NEW}&tab=code`);
    await mine();
  });
});

it('what was typed at the new place already is not replaced by what stood at the old one', () => {
  const drafts = new Map([['old', { text: 'a' }], ['new', { text: 'b' }]]) as never as DraftStore;
  moveDraft(drafts, () => undefined, 'old', 'new');
  expect([drafts.get('old')?.text, drafts.get('new')?.text]).toEqual(['a', 'b']);
  const from = { compId: 'c1', path: 'default/1/weather.ts', route: '/weather' } as never;
  const to = itemKey({ compId: 'c1', path: 'default/1/sky.ts' });
  const form = (of: string, body: string) => ({ current: { of, method: 'POST' as const, route: '/x', body, bodyAs: undefined, name: '', typed: true } });
  const forms: TestForms = new Map([[itemKey(from), form(itemKey(from), 'a')], [to, form(to, 'b')]]);
  moveForm(forms, from, 'default/1/sky.ts');
  expect([forms.get(itemKey(from))?.current?.body, forms.get(to)?.current?.body]).toEqual(['a', 'b']);
  // A name for a saved test alone is typed too, and does not mark the request as changed.
  forms.set(to, { current: { ...form(to, '').current, name: 'rain', typed: false } });
  moveForm(forms, from, 'default/1/sky.ts');
  expect(forms.get(to)?.current?.name).toBe('rain');
});

it('a Test request already sent, without a body or a name, goes along too', () => {
  const from = { compId: 'c1', path: 'default/1/weather.ts', route: '/weather' } as never;
  const forms: TestForms = new Map([[itemKey(from), { current: { of: itemKey(from), method: 'POST', route: '/weather?city=Oslo', body: '', bodyAs: undefined, name: '', typed: false } }]]);
  moveForm(forms, from, 'default/1/sky.ts');
  expect([...forms.values()].map((f) => [f.current?.method, f.current?.route])).toEqual([['POST', '/sky?city=Oslo']]);
});
