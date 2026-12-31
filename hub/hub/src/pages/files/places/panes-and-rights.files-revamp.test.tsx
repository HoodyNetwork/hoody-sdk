// The new page: the computer a person was on is waited for, never replaced by another one that answers sooner, and it
// is named where files go; a phone has both sides of a copy, one at a time, and a window that gets narrow takes nobody's work
// away; and a folder that may only be read, or whose computer stopped, offers no change and sends none.
// drawn: which side is shown and what a narrow window keeps of an open dialog only shows on the drawn page
import { answers, computerHandle, containersRoute, fixtureWorld, localSetting, reply, type FixtureRequest, type FixtureRule } from '@core';
import { act, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFiles, sentChanges, uploadFaults } from '../fixtures';
import page from '../page';
import { browseHref } from '../reach/reach.pure';
import storageWords from '../storage/strings.en.json';
import placeWords from './strings.en.json';
import filesWords from '../strings.en.json';
import transferWords from '../Transfer.strings.en.json';

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const CEDAR = fixtureWorld.computers.find((c) => c.name === 'cedar')!;
const HANDLE = computerHandle(ATLAS);
const PHOTOS = '/hoody/shares/photos-7e5d9c1b';
const at = (path: string, rest = '') => `/files?a=${HANDLE}&ap=${encodeURIComponent(path)}${rest}`;
const HOME = at('/home/ada');
const beside = (path: string, handle = HANDLE) => `&panes=two&b=${handle}&bp=${encodeURIComponent(path)}`;

/** A screen that can change its width while the page is open. */
const screenIs = (first: 'phone' | 'wide') => {
  let now = first;
  const subs = new Set<() => void>();
  const matches = (q: string) => now === 'phone' && /width|coarse|hover: none/.test(q);
  vi.stubGlobal('matchMedia', (q: string) => ({ get matches() { return matches(q); }, media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: (_: string, f: () => void) => { subs.add(f); }, removeEventListener: (_: string, f: () => void) => { subs.delete(f); }, dispatchEvent: () => false }));
  return (next: 'phone' | 'wide') => act(async () => { now = next; for (const f of [...subs]) f(); });
};

beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

type Page = Awaited<ReturnType<typeof renderPage>>;
const search = (r: Page) => r.router.state.location.search as Record<string, string>;
const plain = (s: string | null | undefined) => (s ?? '').replace(/[\u2066-\u2069]/g, '');
const pane = (name: string) => screen.findByRole('region', { name });
const row = async (name: string) => (await screen.findByText(name, { selector: 'span' }, { timeout: 10_000 })).closest<HTMLElement>('tr, [role=row], li')!;
const rowMenu = async (name: string) => { await userEvent.click(within(await row(name)).getAllByRole('button').at(-1)!); return screen.findByRole('menu'); };
const item = (m: HTMLElement, name: string | RegExp) => within(m).getByRole('menuitem', { name });
const later = (ms: number) => act(async () => { await new Promise((done) => setTimeout(done, ms)); });

describe('the computer a person was on', () => {
  const open = { has_proxy_permissions: false, proxy_permissions_scope: 'none' };
  /** A hundred other computers that run come first; the person's own ones are on the second page, `second` after it was asked.
   *  This browser remembers atlas from another visit (written once the page is up: a fixture boot clears what was there). */
  const twoPages = (second: { delayMs?: number; status?: number }): FixtureRule => {
    const all = [...Array.from({ length: 100 }, (_, i) => ({ ...ATLAS, id: `0f0f0f0f0f0f0f0f0f${i.toString(16).padStart(6, '0')}`, name: `box-${i}` })), ...fixtureWorld.computers].map((c) => ({ ...c, ...open }));
    return reply(containersRoute, (r: FixtureRequest) => {
      const n = Number(r.query.page ?? 1);
      if (n === 1) localSetting('hub_active_computer:{uid}', { account: true }).set(ATLAS.id);
      if (n > 1 && second.status) return { status: second.status, body: { error: 'SERVER_ERROR' } };
      return { status: 200, ...(n > 1 && second.delayMs ? { delayMs: second.delayMs } : {}), body: { data: { computers: all.slice((n - 1) * 100, n * 100), pagination: { total: all.length, page: n, limit: 100, totalPages: 2 } } } };
    });
  };

  it('is waited for while the list is still read: no other one is opened, and none is written into the address', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: '/files', computer: false, rules: [twoPages({ delayMs: 1_500 })] });
    await later(600);
    expect(search(r).a).toBeUndefined();
    await waitFor(() => expect(search(r).a).toBe(HANDLE), { timeout: 10_000 });
    expect(await screen.findByRole('heading', { level: 1, name: 'Home folder' })).toBeInTheDocument();
  }, 30_000);

  it('where the rest of the list can’t be read, the person picks: nothing is opened in its place', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: '/files', computer: false, rules: [twoPages({ status: 500 })] });
    await later(1_500);
    expect(search(r).a).toBeUndefined();
    expect(screen.getAllByText(filesWords['pick.title']).length).toBeGreaterThan(0);
  }, 30_000);

  it('with none remembered the first one that runs is opened at once', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: '/files', computer: false });
    await waitFor(() => expect(search(r).a).toBe(HANDLE), { timeout: 10_000 });
  }, 20_000);

  it('is named on a phone where an upload is confirmed (over the folder the Hub’s own bar names it)', async () => {
    screenIs('phone');
    await renderPage(page, { state: 'placesFive', path: HOME });
    expect(await screen.findByRole('heading', { level: 1, name: 'Home folder' })).toBeInTheDocument();
    await row('notes.txt');
    await userEvent.upload(document.querySelector<HTMLInputElement>('input[type=file]')!, new File(['x'], 'plan.txt'));
    const where = await within(await screen.findByRole('dialog')).findByRole('group', { name: 'Where' });
    // The place is a choice there: the computer's button and the folder's, each with what is chosen.
    expect(within(where).getByRole('button', { name: /atlas/ })).toBeInTheDocument();
    expect(within(where).getByRole('button', { name: /\/home\/ada/ })).toBeInTheDocument();
  }, 20_000);
});

describe('both sides of a copy on a phone', () => {
  it('Two panes is in the menu of the header, shows From and To one at a time, and Copy goes to the other side', async () => {
    screenIs('phone');
    const r = await renderPage(page, { state: 'placesFive', path: `${HOME}&b=${HANDLE}&bp=%2Ftmp&panes=one` });
    await row('notes.txt');
    expect(screen.queryByRole('radio', { name: filesWords['side.b'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(item(await screen.findByRole('menu'), /^Two panes/));
    await waitFor(() => expect(search(r).panes).toBe('two'));
    expect(await screen.findByRole('radio', { name: filesWords['side.a'] })).toBeChecked();
    const m = await rowMenu('notes.txt');
    await userEvent.click(item(m, /^Copy to .*tmp/));
    const go = await screen.findByRole('dialog');
    expect(plain(go.textContent)).toContain('/tmp/notes.txt');
    await userEvent.click(within(go).getByRole('button', { name: transferWords['copy.primary'] }));
    await waitFor(() => expect(sentChanges).toEqual(['copy:/home/ada/notes.txt>/tmp/notes.txt']), { timeout: 5_000 });
    await userEvent.click(screen.getByRole('radio', { name: filesWords['side.b'] }));
    await waitFor(() => expect(search(r).side).toBe('b'));
    expect(within(await pane('Right pane')).getByText('notes.txt')).toBeVisible();
  }, 40_000);

  it('the side that shows says how an upload goes on, whichever side it was sent from', async () => {
    screenIs('phone');
    uploadFaults.push({ match: '/srv/app/plan.txt', mode: 'slow', ms: 20_000 });
    await renderPage(page, { state: 'placesFive', path: `${HOME}${beside('/srv/app')}&side=b` });
    const right = await pane('Right pane');
    await within(right).findByText('server.js', {}, { timeout: 10_000 });
    await userEvent.upload(right.querySelector<HTMLInputElement>('input[type=file]')!, new File(['x'], 'plan.txt'));
    const go = await screen.findByRole('dialog');
    await waitFor(() => expect(isOff(within(go).getByRole('button', { name: /^Upload/ }))).toBe(false));
    await userEvent.click(within(go).getByRole('button', { name: /^Upload/ }));
    await waitFor(() => expect(sentChanges).toEqual(['upload:/srv/app/plan.txt']));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const line = /Uploading to .*app/;
    expect(await within(await pane('Right pane')).findByText((_, el) => el?.children.length === 0 && line.test(plain(el.textContent)))).toBeVisible();
    await userEvent.click(screen.getByRole('radio', { name: filesWords['side.a'] }));
    expect(await within(await pane('Left pane')).findByText((_, el) => el?.children.length === 0 && line.test(plain(el.textContent)))).toBeVisible();
  }, 40_000);

  it('a phone still opens with one pane where two were only chosen on another screen', async () => {
    const turn = screenIs('phone');
    const r = await renderPage(page, { state: 'placesFive', path: HOME });
    await row('notes.txt');
    // Chosen while this page is up, as another tab would (a fixture boot clears what was there before).
    act(() => { localSetting('hub.v3.pane.files.panes').set('two'); });
    expect(screen.queryByRole('radio', { name: filesWords['side.b'] })).toBeNull();
    expect(search(r).panes).toBeUndefined();
    // The same choice on a wide screen: two panes.
    await turn('wide');
    expect(await pane('Right pane')).toBeVisible();
  }, 20_000);

  it('Browse into the second side shows that side', () => {
    const q = { a: HANDLE, ap: '/etc', b: computerHandle(CEDAR), panes: 'two' };
    expect(browseHref('/files', q, CEDAR, '/data', { two: true })).toMatch(/&side=b/);
    expect(browseHref('/files', { ...q, side: 'b' }, ATLAS, '/srv', { two: true })).not.toMatch(/side=/);
  });
});

describe('a window that gets narrow, and wide again', () => {
  it('keeps the dialog that is open with what was typed, in either pane', async () => {
    for (const [side, name] of [['Left pane', 'notes.txt'], ['Right pane', 'server.js']] as const) {
      const turn = screenIs('wide');
      const r = await renderPage(page, { state: 'placesFive', path: `${HOME}${beside('/srv/app')}` });
      const own = within(await pane(side));
      await userEvent.click(within((await own.findByText(name, {}, { timeout: 10_000 })).closest<HTMLElement>('tr, [role=row], li')!).getAllByRole('button').at(-1)!);
      await userEvent.click(item(await screen.findByRole('menu'), /^Rename/));
      const field = await screen.findByRole('textbox', { name: 'Name' });
      await userEvent.clear(field);
      await userEvent.type(field, 'half-typed');
      await turn('phone');
      expect(await screen.findByRole('textbox', { name: 'Name' })).toHaveValue('half-typed');
      await turn('wide');
      expect(await screen.findByRole('textbox', { name: 'Name' })).toHaveValue('half-typed');
      r.unmount();
    }
  }, 60_000);

  it('keeps the files chosen for an upload, and the rows that are picked', async () => {
    const turn = screenIs('wide');
    await renderPage(page, { state: 'placesFive', path: `${HOME}${beside('/srv/app')}` });
    const left = await pane('Left pane');
    await within(left).findByText('notes.txt', {}, { timeout: 10_000 });
    await userEvent.click(within((within(left).getByText('notes.txt')).closest<HTMLElement>('tr, [role=row], li')!).getByRole('checkbox'));
    await userEvent.upload(left.querySelector<HTMLInputElement>('input[type=file]')!, new File(['x'], 'plan.txt'));
    expect(within(await screen.findByRole('dialog')).getByText('plan.txt')).toBeInTheDocument();
    await turn('phone');
    expect(within(await screen.findByRole('dialog')).getByText('plan.txt')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await turn('wide');
    await waitFor(async () => expect(within((within(await pane('Left pane')).getByText('notes.txt')).closest<HTMLElement>('tr, [role=row], li')!).getByRole('checkbox')).toBeChecked());
  }, 40_000);
});

describe('a folder shared to be read', () => {
  it('offers no change: no Upload, no New folder, Rename and Delete off with the reason; a copy out of it goes', async () => {
    await renderPage(page, { state: 'placesFive', path: at(PHOTOS, beside('/tmp')) });
    const left = await pane('Left pane');
    await within(left).findByText('harbour.jpg', {}, { timeout: 10_000 });
    for (const name of ['Upload', 'New folder']) await waitFor(() => expect(within(left).queryByRole('button', { name })).toBeNull());
    expect(within(left).getByText('Read only')).toBeInTheDocument();
    const m = await rowMenu('harbour.jpg');
    for (const name of [/^Rename/, /^Delete/, /^Move to .*tmp/]) {
      expect(item(m, name)).toHaveAttribute('aria-disabled', 'true');
      expect(item(m, name)).toHaveAccessibleDescription(new RegExp(filesWords['changes.folderReadOnly']));
    }
    await userEvent.click(item(m, /^Copy to .*tmp/));
    expect(plain((await screen.findByRole('dialog')).textContent)).toContain('/tmp/harbour.jpg');
  }, 30_000);

  it('takes nothing from the other side either, and says so there', async () => {
    await renderPage(page, { state: 'placesFive', path: `${HOME}${beside(PHOTOS)}` });
    await within(await pane('Right pane')).findByText('harbour.jpg', {}, { timeout: 10_000 });
    await waitFor(async () => expect(within(await pane('Right pane')).getByText('Read only')).toBeInTheDocument());
    const m = await rowMenu('notes.txt');
    for (const how of [/^Copy to /, /^Move to /]) {
      const x = item(m, how);
      expect(x).toHaveAttribute('aria-disabled', 'true');
      expect(x).toHaveAccessibleDescription(new RegExp(filesWords['changes.sideReadOnly']));
    }
  }, 30_000);
});

describe('a computer that stops while the page is open', () => {
  const stops = () => {
    let status = 'running';
    const rule = reply(containersRoute, () => answers.ok({ data: { computers: fixtureWorld.computers.map((c) => ({ ...c, status: c.id === ATLAS.id ? status : c.status, has_proxy_permissions: false, proxy_permissions_scope: 'none' })) } }));
    return { rule, stop: (r: Page) => act(async () => { status = 'stopped'; await r.queryClient.refetchQueries({ type: 'active' }); }) };
  };

  it('offers no change any more, though its last listing is still here', async () => {
    const s = stops();
    const r = await renderPage(page, { state: 'placesFive', path: HOME, rules: [s.rule] });
    await row('notes.txt');
    expect(screen.getByRole('button', { name: 'Upload' })).toBeInTheDocument();
    await s.stop(r);
    expect(await screen.findByText(/^Start atlas to see its files/)).toBeInTheDocument();
    for (const name of ['Upload', 'New folder']) expect(screen.queryByRole('button', { name })).toBeNull();
  }, 30_000);

  it('the page of a storage says to start it, not that its lists are being read', async () => {
    const s = stops();
    const r = await renderPage(page, { state: 'megaClosed', path: `/files?a=${HANDLE}&place=b%3A${'5e'.repeat(8)}`, rules: [s.rule] });
    const named = async () => [await screen.findByRole('button', { name: placeWords['open.go'] }), await screen.findByRole('button', { name: 'Remove…' })];
    for (const b of await named()) await waitFor(() => expect(isOff(b)).toBe(false));
    await s.stop(r);
    for (const b of await named()) await waitFor(() => { expect(isOff(b)).toBe(true); expect(b).toHaveAccessibleDescription(new RegExp(storageWords.notRunning)); });
  }, 30_000);

  it('a dialog that was open sends nothing, and says why', async () => {
    const s = stops();
    const r = await renderPage(page, { state: 'placesFive', path: HOME, rules: [s.rule] });
    await userEvent.click(item(await rowMenu('notes.txt'), /^Rename/));
    const field = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(field);
    await userEvent.type(field, 'other.txt');
    const go = screen.getByRole('button', { name: 'Rename' });
    await waitFor(() => expect(isOff(go)).toBe(false));
    await s.stop(r);
    if (!isOff(go)) await userEvent.click(go);
    expect(sentChanges).toEqual([]);
    expect((await screen.findAllByText(filesWords['changes.notRunning'])).length).toBeGreaterThan(0);
  }, 30_000);
});

it('two computers side by side are not told to drag between them', async () => {
  await renderPage(page, { state: 'placesFive', path: `${HOME}${beside('/data', computerHandle(CEDAR))}` });
  await row('notes.txt');
  await pane('Right pane');
  expect(screen.queryByText(filesWords['drop.panes'])).toBeNull();
}, 20_000);
