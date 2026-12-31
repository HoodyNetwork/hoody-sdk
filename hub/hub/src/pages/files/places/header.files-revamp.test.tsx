// What stands around the files on the page with the places list: one short header with the folder's buttons in it, on a phone as good as nothing before the first
// file; the same words about uploads as the list; one search field; and a sort mark that says the order the files are in. The
// page before it (?files=old) keeps its own.
// drawn: the title, its line and its buttons for the place that is open only show on the drawn page
import { computerHandle, fixtureWorld } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';
import { fivePlaces, MEGA_FIRST, megaOpen } from '../places.fixtures';
import { storageRules } from '../storage/fixtures';
import filesWords from '../strings.en.json';

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const HANDLE = computerHandle(ATLAS);
const HOME = `/files?a=${HANDLE}&ap=%2Fhome%2Fada`;
const MEGA = `/files?a=${HANDLE}&ap=${encodeURIComponent(MEGA_FIRST)}`;

beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

type Page = Awaited<ReturnType<typeof renderPage>>;
const search = (r: Page) => r.router.state.location.search as Record<string, string>;
const media = (on: RegExp) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: on.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));
const phone = () => media(/width|coarse|hover: none/);
const plain = (s: string | null | undefined) => (s ?? '').replace(/[\u2066-\u2069]/g, '');
const head = async (name: string) => (await screen.findByRole('heading', { level: 1, name })).closest('header')!;

describe('the page', () => {
  it('is what /files opens by itself: the places stand beside the folder with nothing asked for in the address', async () => {
    const r = await renderPage(page, { path: '/files' });
    expect(await screen.findByRole('link', { name: /^Add a place/ }, { timeout: 10_000 })).toBeInTheDocument();
    expect(Object.keys(search(r))).not.toContain('files');
    expect(await head('Home folder')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Browse' })).toBeNull();
  });
});

describe('the header over the files', () => {
  it('has the name, its line and every button of the folder, on one row; what few people need is in the folder’s own menu', async () => {
    await renderPage(page, { state: 'placesFive', path: MEGA });
    // The first page of this file loads its code too.
    await screen.findByText('budget.xlsx', {}, { timeout: 10_000 });
    const h = await head('MEGA');
    for (const name of ['Two panes', 'New folder', 'More', 'Upload']) expect(within(h).getByRole('button', { name })).toBeInTheDocument();
    expect(screen.queryByText(/Hoody Files/)).toBeNull();
    // Said once: the pane under it has none of them.
    const pane = screen.getByRole('region', { name: 'Left pane' });
    for (const name of ['New folder', 'Upload', 'More']) expect(within(pane).queryByRole('button', { name })).toBeNull();
  });

  it('New folder in the header makes it in the folder shown', async () => {
    await renderPage(page, { state: 'placesFive', path: HOME });
    await screen.findByText('notes.txt');
    await userEvent.click(within(await head('Home folder')).getByRole('button', { name: 'New folder' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox'), 'plans{Enter}');
    expect(await within(screen.getByRole('region', { name: 'Left pane' })).findByText('plans')).toBeInTheDocument();
  });

  it('a computer that does not run has its menu in the header, and no row that holds nothing else', async () => {
    await renderPage(page, { state: 'megaOpen', path: '/files?a=cedar.00c3' });
    expect(await screen.findByText(/^Start cedar to see its files/)).toBeInTheDocument();
    expect(within(await head('Disk of cedar')).getByRole('button', { name: 'More' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'More' })).toHaveLength(1);
  });

  it('the home folder of a computer that does not run shows no path: which folder it is, is not known', async () => {
    await renderPage(page, { state: 'megaOpen', path: '/files?a=cedar.00c3&ap=~' });
    expect(await screen.findByText(/^Start cedar to see its files/)).toBeInTheDocument();
    expect(await head('Home folder')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Path' })).toBeNull();
    expect(screen.getByRole('button', { name: /cedar.*Left pane: computer/ })).toBeInTheDocument();
  });

  it('a page without a folder keeps its menu in the header, named after it', async () => {
    await renderPage(page, { state: 'placesFive', path: `/files?a=${HANDLE}&place=add` });
    await userEvent.click(within(await head('Add a place')).getByRole('button', { name: 'More for Add a place' }));
    expect(await screen.findByRole('menuitem', { name: /^Use with your agent/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^More/, hidden: true })).toHaveLength(1);
  });

  it('the agent drawer opens from the menu, and has no button and no tip of its own here', async () => {
    await renderPage(page, { state: 'placesFive', path: HOME });
    await screen.findByText('notes.txt');
    await userEvent.click(within(await head('Home folder')).getByRole('button', { name: 'More' }));
    await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: /^Use with your agent/ }));
    expect(await screen.findByRole('dialog', { name: 'Use with your agent' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('two panes have the title Files, and the header’s buttons are for the pane in use', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: HOME });
    await userEvent.click(within(await head('Home folder')).getByRole('button', { name: 'Two panes' }));
    const h = await head('Files');
    expect(within(h).getAllByRole('button', { name: 'Upload' })).toHaveLength(1);
    expect(within(screen.getByRole('region', { name: 'Left pane' })).queryByRole('button', { name: 'Upload' })).toBeNull();
    expect(within(h).queryByText(filesWords.subtitle)).toBeNull();
    expect(within(h).getByRole('button', { name: 'One pane' })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Right pane' })).toBeInTheDocument();
    await userEvent.click(within(h).getByRole('button', { name: 'One pane' }));
    expect(await head('Home folder')).toBeInTheDocument();
    expect(search(r).panes).toBe('one');
  });

  it('the title names the place, the bar has the real path from the top, and the way up is always there', async () => {
    await renderPage(page, { state: 'placesFive', path: MEGA });
    await screen.findByText('budget.xlsx');
    const pane = screen.getByRole('region', { name: 'Left pane' });
    const pieces = () => [...within(pane).getByRole('list', { name: 'Path' }).querySelectorAll('[data-path-piece]')].map((x) => plain(x.textContent));
    expect(pieces()[0]).toBe('/');
    expect(pieces().at(-1)).toBe(MEGA_FIRST.split('/').at(-1));
    expect(within(pane).getByRole('button', { name: 'One folder up' })).toBeInTheDocument();
    await userEvent.click(within(pane).getByText('Documents'));
    expect(plain((await head('Documents')).textContent)).toContain('MEGA · ada@example.com');
    expect(pieces().at(-1)).toBe('Documents');
    await userEvent.click(within(pane).getByRole('button', { name: 'One folder up' }));
    expect(await head('MEGA')).toBeInTheDocument();
  });
});

describe('on a phone', () => {
  it('shows one pane, also where two were chosen on a bigger screen, and leaves that choice alone', async () => {
    phone();
    const r = await renderPage(page, { state: 'placesFive', path: `${HOME}&b=${HANDLE}&bp=%2Fsrv` });
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: filesWords['side.b'] })).toBeNull();
    expect(search(r)).toMatchObject({ bp: '/srv' });
  });

  it.each([
    ['the second pane before a computer is chosen', 'ap=%2Fhome%2Fada&panes=two&side=b', HANDLE, 'One pane'],
    ['an address that is no folder', 'ap=%2Fsrv%2F..%2F..', HANDLE, 'Two panes'],
  ])('%s keeps the menu in the header, with every way on', async (_, rest, handle, panes) => {
    phone();
    await renderPage(page, { state: 'placesFive', path: `/files?a=${handle}&${rest}` });
    await userEvent.click(await screen.findByRole('button', { name: /^More/ }, { timeout: 10_000 }));
    const menu = await screen.findByRole('menu');
    for (const name of [panes, 'All places']) expect(within(menu).getByRole('menuitem', { name })).toBeInTheDocument();
    // What an agent is told is about the pane's own computer: without one it is not offered.
    expect(within(menu).queryByRole('menuitem', { name: /^Use with your agent/ }) !== null).toBe(!rest.includes('side=b'));
    expect(screen.getAllByRole('button', { name: /^More/, hidden: true })).toHaveLength(1);
  }, 30_000);

  it('an address with a computer that is not in the list keeps the way to the places and the panes', async () => {
    phone();
    await renderPage(page, { state: 'placesFive', path: '/files?a=nobody.ffff&ap=%2F' });
    const more = async () => userEvent.click(await screen.findByRole('button', { name: /^More/ }, { timeout: 10_000 }));
    await more();
    expect(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Two panes' })).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'All places' }));
    // On a phone the list is a page of its own.
    expect(await screen.findByRole('link', { name: 'MEGA' }, { timeout: 10_000 })).toBeInTheDocument();
  }, 30_000);

  it('what is wrong stands over the files, and not once more under the name', async () => {
    phone();
    await renderPage(page, { state: 'placesUploads', path: MEGA });
    expect(await screen.findByText(/^2 files written here have not reached MEGA yet/)).toBeInTheDocument();
    expect(plain((await head('MEGA')).textContent)).not.toMatch(/uploaded/);
  });

  it('nobody is told to drag: a folder with files says nothing, an empty one what works', async () => {
    phone();
    const r = await renderPage(page, { state: 'placesFive', path: HOME });
    await screen.findByText('notes.txt');
    expect(screen.queryByText(/Drop files|Drag /)).toBeNull();
    await act(async () => { r.router.history.push(`/files?a=${HANDLE}&ap=%2Ftmp`); await r.router.load(); });
    expect(await screen.findByText('Upload puts files into this folder.')).toBeInTheDocument();
    expect(screen.queryByText(/Drop files|Drag /)).toBeNull();
  });
});

describe('an empty folder', () => {
  const EMPTY = `/files?a=${HANDLE}&ap=%2Ftmp`;
  const acts = async (title: string) => (await screen.findByText(title)).parentElement!;
  const words = (el: HTMLElement) => within(el).getAllByRole('button').map((x) => plain(x.textContent));

  it('offers Upload in the header and the way up in the empty folder', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: EMPTY });
    const slot = await acts('This folder is empty.');
    expect(words(slot)).toEqual(['Up one folder']);
    expect(screen.getAllByRole('button', { name: 'Upload' })).toHaveLength(1);
    expect(within(slot).getByRole('button', { name: 'Up one folder' })).toHaveAttribute('data-text-button');
    const header = await head('tmp');
    expect(within(header).getByRole('button', { name: 'Upload' })).toBeInTheDocument();
    await userEvent.upload(header.querySelector<HTMLInputElement>('input[type=file]')!, new File(['x'], 'plan.txt'));
    expect(await within(await screen.findByRole('dialog')).findByText('plan.txt')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(within(await acts('This folder is empty.')).getByRole('button', { name: 'Up one folder' }));
    expect(await head('Disk of atlas')).toBeInTheDocument();
    expect(search(r).ap).toBeUndefined();
  });

  it('the home folder too: Upload, then the way to the system’s folders', async () => {
    await renderPage(page, { state: 'homeEmpty', path: HOME });
    expect(words(await acts('The home folder is empty.'))).toEqual(['Go to the top folder']);
  });

  it('a session that may not change files has the way out alone, and no line about dragging', async () => {
    await renderPage(page, { state: 'tokenRead', path: EMPTY });
    expect(words(await acts('This folder is empty.'))).toEqual(['Up one folder']);
    expect(screen.queryByText(/Drop files|Drag /)).toBeNull();
  });

  it('the page before keeps its one way on', async () => {
    await renderPage(page, { state: 'placesFive', path: `/files?files=old&a=${HANDLE}&ap=%2Ftmp` });
    expect(words(await acts('This folder is empty.'))).toEqual(['Up one folder']);
  });
});

describe('what can be dragged is said once', () => {
  const two = (at: string) => `/files?${at}a=${HANDLE}&ap=%2Fhome%2Fada&panes=two&b=${HANDLE}&bp=`;

  it('two panes: no line under them (the pointer says where a dragged row goes); an empty pane speaks of itself', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: `${two('')}%2Fsrv%2Fapp` });
    await screen.findByText('notes.txt');
    await screen.findByText('server.js');
    expect(screen.queryByText(filesWords['drop.panes'])).toBeNull();
    await act(async () => { r.router.history.push(`${two('')}%2Ftmp`); await r.router.load(); });
    expect(await within(screen.getByRole('region', { name: 'Right pane' })).findByText(filesWords['drop.guide'])).toBeInTheDocument();
    expect(screen.queryByText(filesWords['drop.panes'])).toBeNull();
  });

  it('not where one of the two shows no folder', async () => {
    await renderPage(page, { state: 'placesFive', path: `${two('').replace(/&b=[^&]+/, '&b=fjord.00f6')}%2Fsrv` });
    await screen.findByText('notes.txt');
    await within(await screen.findByRole('region', { name: 'Right pane' })).findByText(/fjord is paused/);
    expect(screen.queryByText(filesWords['drop.panes'])).toBeNull();
  });

  it('the page before says it in each pane as ever', async () => {
    await renderPage(page, { state: 'placesFive', path: `${two('files=old&')}%2Fsrv%2Fapp` });
    await screen.findByText('server.js');
    await waitFor(() => expect(screen.getAllByText(filesWords['drop.panes'])).toHaveLength(2));
  });
});

describe('uploads are said in one way', () => {
  it('where all is well only whose it is stands beside the name; its own page says that nothing waits, and "Synced" stands nowhere', async () => {
    await renderPage(page, { state: 'placesFive', path: MEGA });
    await screen.findByText('budget.xlsx');
    await waitFor(async () => expect(plain((await head('MEGA')).textContent)).toContain('ada@example.com'));
    expect(screen.queryByText(/Synced|waiting to upload/)).toBeNull();
    await userEvent.click(within(await head('MEGA')).getByRole('button', { name: 'More' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Manage/ }));
    await screen.findByText('About this place');
    expect(screen.getByText('Nothing waiting to upload', { selector: 'dd, dd *' })).toBeInTheDocument();
    expect(screen.queryByText(/Synced/)).toBeNull();
  });

  it('a storage whose files are found by a bucket says so on its page too', async () => {
    const s3 = { ...megaOpen, backends: megaOpen.backends!.map((b) => ({ ...b, backend_type: 's3', server: 's3:generic' })) };
    await renderPage(page, { state: 'megaOpen', path: `/files?a=${HANDLE}&place=${encodeURIComponent(`m:${megaOpen.mounts![0]!.id}`)}`, rules: storageRules({ seed: s3, seedOnly: ATLAS.id }) });
    expect(await screen.findByText(/found by a bucket/)).toBeInTheDocument();
    expect(await screen.findByText('Nothing waiting to upload', { selector: 'dd, dd *' })).toBeInTheDocument();
  });

  it('a place that does not say is said to be not known', async () => {
    await renderPage(page, { state: 'placesUploads', path: `/files?a=${HANDLE}&ap=${encodeURIComponent('/hoody/mounts/permanent/backups-77be01d94cf2a358')}` });
    await waitFor(async () => expect(plain((await head('Backups')).textContent)).toMatch(/uploads not known/));
  });

  it('a read that failed since the last answer is no answer', async () => {
    let how: 'ok' | 'fail' = 'ok';
    const r = await renderPage(page, { state: 'placesFive', path: MEGA, rules: storageRules({ seed: fivePlaces, seedOnly: ATLAS.id, lists: () => how }) });
    const line = async () => plain((await head('MEGA')).textContent);
    await waitFor(async () => expect(await line()).toContain('ada@example.com'));
    expect(await line()).not.toMatch(/not known/);
    how = 'fail';
    await act(async () => { await r.queryClient.refetchQueries({ type: 'active' }); });
    await waitFor(async () => expect(await line()).toContain('ada@example.com · uploads not known'));
  });
});

describe('one search field', () => {
  it('searches this folder as one types, and offers the folders below with the same words', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: HOME });
    await screen.findByText('notes.txt');
    const pane = screen.getByRole('region', { name: 'Left pane' });
    const fields = within(pane).getAllByRole('searchbox');
    expect(fields).toHaveLength(1);
    expect(fields[0]).toHaveAttribute('placeholder', 'Search this folder');
    expect(within(pane).queryByRole('button', { name: /in the folders below/ })).toBeNull();
    await userEvent.type(fields[0]!, 'README');
    const below = await within(pane).findByRole('button', { name: 'Look for README in the folders below too' });
    await userEvent.click(below);
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByRole('searchbox')).toHaveValue('README');
    expect(await within(drawer).findByText(/README\.md$/)).toBeInTheDocument();
    expect(r.router.state.location.pathname).toBe('/files');
  });

  it('at the top of the computer the words stay while one picks the folder to look in', async () => {
    await renderPage(page, { state: 'placesFive', path: `/files?a=${HANDLE}` });
    const pane = await screen.findByRole('region', { name: 'Left pane' });
    await within(pane).findByText('etc');
    await userEvent.type(within(pane).getByRole('searchbox'), 'README');
    await userEvent.click(await within(pane).findByRole('button', { name: 'Look for README in the folders below too' }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(await within(drawer).findByRole('button', { name: 'Find in /home' }));
    expect(await within(drawer).findByText(/README\.md$/)).toBeInTheDocument();
  });
});

describe('the sort mark says the order the files are in', () => {
  const names = () => [...screen.getByRole('region', { name: 'Left pane' }).querySelectorAll('tbody tr')].map((x) => plain(x.querySelector('td:nth-child(2), th')?.textContent)).filter(Boolean);
  const sorted = (name: string) => screen.getByRole('columnheader', { name: new RegExp(`^${name}`) }).getAttribute('aria-sort');

  it('by name, folders first; the other way round folders still come first; by kind it is the kind', async () => {
    await renderPage(page, { state: 'placesFive', path: `/files?a=${HANDLE}&ap=%2Fsrv%2Fapp` });
    await screen.findByText('server.js');
    await waitFor(() => expect(sorted('Name')).toBe('ascending'));
    expect(sorted('Kind')).toBe('none');
    const first = names();
    expect(first.map((x) => /public|package\.json|server\.js/.exec(x)?.[0])).toEqual(['public', 'package.json', 'server.js']);
    await userEvent.click(within(screen.getByRole('columnheader', { name: /^Name/ })).getByRole('button'));
    await waitFor(() => expect(sorted('Name')).toBe('descending'));
    expect(names().map((x) => /public|package\.json|server\.js/.exec(x)?.[0])).toEqual(['public', 'server.js', 'package.json']);
    await userEvent.click(within(screen.getByRole('columnheader', { name: /^Kind/ })).getByRole('button'));
    await waitFor(() => expect(sorted('Kind')).toBe('ascending'));
    expect(names()[0]).toContain('public');
  });
});

describe('the page before (?files=old)', () => {
  it('keeps its header, its Find button, its hint and its sort', async () => {
    await renderPage(page, { state: 'placesFive', path: `/files?files=old&a=${HANDLE}&ap=%2Fhome%2Fada` });
    await screen.findByText('notes.txt');
    expect(screen.getByRole('button', { name: 'Use with your agent' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Two panes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: filesWords['action.find'] })).toBeInTheDocument();
    expect(screen.getByText(filesWords['drop.guide'])).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /^Kind/ })).toHaveAttribute('aria-sort', 'ascending');
  });
});
