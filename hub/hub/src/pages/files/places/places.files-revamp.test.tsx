// The Files page with its places beside the browser: every place is one press from its files, what needs the person is
// said where it is met and nowhere else, adding a service ends in its folder, and the page before it is still there under its own address (?files=old).
// drawn: the way from the list to a place and back is only known to the drawn page
import { computerHandle, fixtureWorld } from '@core';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { removeItem, resetFiles } from '../fixtures';
import page from '../page';
import { MEGA_FIRST } from '../places.fixtures';
import type { Held, Mount } from '../storage/logic';
import filesWords from '../strings.en.json';
import { placesOn, rootOf } from './frame';
import { diskNearlyFull, listHref, pageHref, serviceIcon, tabHref, waitingOf } from './places.pure';

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const HANDLE = computerHandle(ATLAS);
const ADA = fixtureWorld.account.email;
const NEW = `/files?a=${HANDLE}&ap=%2Fhome%2Fada`;

beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

type Page = Awaited<ReturnType<typeof renderPage>>;
const search = (r: Page) => r.router.state.location.search as Record<string, string>;
const places = () => screen.findByRole('navigation', { name: 'Places' });
const placesNamed = async (name: string) => within(await places()).findAllByRole('link', { name });
/** A place in the list, by its name. */
const placeIn = async (name: string | RegExp) => within(await places()).findByRole('link', { name });
const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
/** The open folder's name is the page's title; the path under it has the real one. */
const folderHeading = heading;

describe('the list', () => {
  it('holds every place with its files one press away', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: NEW });
    for (const name of ['Home folder', 'Disk of atlas', 'MEGA', 'Google Drive', 'Backups', 'photos', 'cedar', 'fjord', 'Shared folders', 'Add a place']) expect(await placeIn(name)).toBeInTheDocument();
    expect(await placeIn('Home folder')).toHaveAttribute('aria-current', 'page');
    await userEvent.click(await placeIn('MEGA'));
    await waitFor(() => expect(search(r)).toMatchObject({ ap: MEGA_FIRST }));
    expect(await folderHeading('MEGA')).toBeInTheDocument();
    expect(await screen.findByText('budget.xlsx')).toBeInTheDocument();
    expect(await placeIn('MEGA')).toHaveAttribute('aria-current', 'page');
  });

  it('a folder of another computer opens the same way, and says whose it is', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: NEW });
    await userEvent.click(await placeIn('photos'));
    await waitFor(() => expect(search(r).ap).toBe('/hoody/shares/photos-7e5d9c1b'));
    expect(await folderHeading('photos')).toBeInTheDocument();
    // Over the folder also what may be done in it: a folder that can only be read says so before a change is refused.
    expect(await screen.findByText(/From cedar · Read only/)).toBeInTheDocument();
  });

  it('a computer that sleeps says what brings its storage back, each state in its own word', async () => {
    await renderPage(page, { state: 'placesFive', path: '/files?a=fjord.00f6' });
    expect(within(await places()).getByText('Resume the computer to see or change its storage.')).toBeInTheDocument();
    expect(screen.queryByText(/^Start fjord to see/)).toBeNull();
    cleanup();
    await renderPage(page, { state: 'megaOpen', path: '/files?a=cedar.00c3' });
    expect(within(await places()).getByText('Start cedar to see its storage')).toBeInTheDocument();
  });

  it('an address that names no computer opens the home folder of the one in the top bar', async () => {
    const r = await renderPage(page, { state: 'placesMega', path: '/files' });
    await waitFor(() => expect(search(r)).toMatchObject({ a: HANDLE, ap: '/home/ada' }));
    expect(await folderHeading('Home folder')).toBeInTheDocument();
  });

  it('comes back to the folder a person was last in, marks its place, and Home folder still leads home', async () => {
    const r = await renderPage(page, { state: 'placesMega', path: `/files?a=${HANDLE}&ap=${encodeURIComponent(MEGA_FIRST)}` });
    expect(await screen.findByText('budget.xlsx')).toBeInTheDocument();
    await act(async () => { r.router.history.push('/files'); await r.router.load(); });
    await waitFor(() => expect(search(r)).toMatchObject({ a: HANDLE, ap: MEGA_FIRST }));
    expect(await placeIn('MEGA')).toHaveAttribute('aria-current', 'page');
    await userEvent.click(await placeIn('Home folder'));
    await waitFor(() => expect(search(r).ap).toBe('/home/ada'));
    expect(await placeIn('Home folder')).toHaveAttribute('aria-current', 'page');
  });

  it('a home folder that can\'t be read is said over the folder shown instead', async () => {
    removeItem('/home/ada');
    const r = await renderPage(page, { state: 'placesMega', path: '/files' });
    await waitFor(() => expect(search(r).ap).toBe('/home'));
    expect(await screen.findByText(/Shown instead: /)).toBeInTheDocument();
  });

  it('a link to one file of a long folder opens the page of the list it is on, once', async () => {
    const r = await renderPage(page, { state: 'placesMega', path: `/files?a=${HANDLE}&ap=%2Fsrv%2Fmedia&asel=photo-119.jpg` });
    expect(await screen.findByText('photo-119.jpg')).toBeInTheDocument();
    expect(search(r)).toMatchObject({ asel: 'photo-119.jpg', apage: '3' });
    // The page the person turns to after that is theirs, with the same file still open in the address.
    await act(async () => { await r.router.navigate({ to: `/files?a=${HANDLE}&ap=%2Fsrv%2Fmedia&asel=photo-119.jpg` as never }); });
    expect(await screen.findByText('photo-001.jpg')).toBeInTheDocument();
    expect(search(r).apage).toBeUndefined();
  });

  it('shared folders stand with the places of the computer they are of, and say how many', async () => {
    await renderPage(page, { state: 'placesFive', path: NEW });
    const mine = within(await within(await places()).findByRole('group', { name: 'atlas' }));
    await waitFor(() => expect(mine.getByRole('link', { name: 'Shared folders' })).toHaveAccessibleDescription(/^1 folder shared with .*atlas/));
    expect(within(within(await places()).getByRole('group', { name: 'My other computers' })).queryByRole('link', { name: 'Shared folders' })).toBeNull();
  });

  it('a folder to share opens its form on Shared folders, and closing the form stays there', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: `${NEW}&tab=storage&share=%2Fhome%2Fada%2Fprojects` });
    const form = await screen.findByRole('dialog', { name: 'Share a folder' });
    await userEvent.click(within(form).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(search(r)).toMatchObject({ place: 'shared' });
    expect(search(r)).not.toHaveProperty('share');
    expect(await heading('Shared folders')).toBeInTheDocument();
  });

  it('is walked and pressed with the keyboard alone', async () => {
    const r = await renderPage(page, { state: 'placesMega', path: NEW });
    const mega = await placeIn('MEGA');
    (await placeIn('Disk of atlas')).focus();
    await userEvent.tab();
    expect(mega).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(search(r).ap).toBe(MEGA_FIRST));
  });

  it('another computer opens in its home folder', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: NEW });
    await userEvent.click(await placeIn('cedar'));
    await waitFor(() => expect(search(r).a).toMatch(/^cedar\./));
    expect(await folderHeading('Home folder')).toBeInTheDocument();
  });

  it('the folder bar shows the real path from "/" on, also in a storage, and Up leads on past it', async () => {
    const r = await renderPage(page, { state: 'placesMega', path: `/files?a=${HANDLE}&ap=${encodeURIComponent(MEGA_FIRST)}` });
    await screen.findByText('budget.xlsx');
    const pane = within(screen.getByRole('region', { name: 'Left pane' }));
    const path = () => [...pane.getByRole('list', { name: 'Path' }).querySelectorAll('[data-path-piece]')].map((x) => x.textContent);
    expect(path()).toEqual(['/', ...MEGA_FIRST.split('/').filter(Boolean)]);
    expect(await folderHeading('MEGA')).toBeInTheDocument();
    await userEvent.click(pane.getByText('Documents'));
    await waitFor(() => expect(search(r).ap).toBe(`${MEGA_FIRST}/Documents`));
    expect(path().at(-1)).toBe('Documents');
    await userEvent.click(pane.getByRole('button', { name: 'One folder up' }));
    await waitFor(() => expect(search(r).ap).toBe(MEGA_FIRST));
    await userEvent.click(pane.getByRole('button', { name: 'One folder up' }));
    await waitFor(() => expect(search(r).ap).toBe(MEGA_FIRST.slice(0, MEGA_FIRST.lastIndexOf('/'))));
  });
});

describe('what needs the person', () => {
  it('nothing waits: no place and no folder says anything of it', async () => {
    await renderPage(page, { state: 'placesMega', path: NEW });
    await placeIn('MEGA');
    expect(screen.queryByText(/files? not uploaded yet|is nearly full/)).toBeNull();
    expect((await places()).querySelector('[data-sign=warn], [data-sign=upload]')).toBeNull();
  });

  it('files not uploaded yet stand in the place’s line and over its folder, and lead to what can be done', async () => {
    const r = await renderPage(page, { state: 'placesWaiting', path: NEW });
    const mega = await placeIn('MEGA');
    await waitFor(() => expect(mega).toHaveAccessibleDescription('3 files could not be uploaded'));
    await userEvent.click(mega);
    await userEvent.click(within(await screen.findByText(/3 files written here have not reached MEGA yet/).then((x) => x.closest<HTMLElement>('[role]')!)).getByRole('button', { name: 'See what waits' }));
    await waitFor(() => expect(search(r).place).toMatch(/^m:mount_/));
    expect(await screen.findByRole('button', { name: /^Deliver/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Stop showing…' }));
    expect(await screen.findByText(/3 files have not reached the service yet\. They stay on atlas/)).toBeInTheDocument();
  });

  it('a folder that isn’t working leads to its page, which says why, and has no button for its files', async () => {
    const r = await renderPage(page, { state: 'placesBroken', path: NEW });
    const mega = await placeIn('MEGA');
    await waitFor(() => expect(mega).toHaveAccessibleDescription('Not working'));
    await userEvent.click(mega);
    await waitFor(() => expect(search(r).place).toMatch(/^m:mount_/));
    expect((await screen.findAllByText(/This folder isn't working/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^Browse files/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Test' }));
    expect(await screen.findByText('Works')).toBeInTheDocument();
  });

  it('the computer’s own disk is said when it is nearly full', async () => {
    await renderPage(page, { state: 'placesDiskFull', path: NEW });
    expect(await screen.findByText(/The disk of .*atlas.* is nearly full: 4\d.* of 50/)).toBeInTheDocument();
    // The list keeps its use in sight, quietly, under the same name as the place that is the whole of it.
    expect(within(await places()).getAllByText('Disk of atlas').length).toBeGreaterThan(1);
  });
});

describe('adding a place', () => {
  it('nothing connected: the home folder shows the services, and one press opens the form on that service', async () => {
    await renderPage(page, { state: 'placesNone', path: NEW });
    await userEvent.click(await screen.findByRole('button', { name: 'MEGA' }));
    const form = await screen.findByRole('dialog');
    expect(await within(form).findByLabelText(/^User name/)).toBeInTheDocument();
    expect(within(form).queryByLabelText(/Access key ID/)).toBeNull();
  });

  it('connect a service, name its folder, and Show files leads to its files', async () => {
    const r = await renderPage(page, { state: 'placesNone', path: `/files?a=${HANDLE}&place=add` });
    await userEvent.click(await screen.findByRole('button', { name: /^MEGA/ }));
    const form = await screen.findByRole('dialog');
    await userEvent.type(await within(form).findByLabelText(/^User name/), ADA);
    await userEvent.type(within(form).getByLabelText(/^Password/), 'not-a-real-one');
    await userEvent.click(within(form).getByRole('button', { name: 'Next' }));
    const go = await within(form).findByRole('button', { name: 'Connect' });
    await waitFor(() => expect(isOff(go)).toBe(false));
    await userEvent.click(go);
    await userEvent.click(await screen.findByRole('button', { name: 'Show files' }, { timeout: 8_000 }));
    await waitFor(() => expect(search(r).ap).toMatch(/^\/mnt\/hoody\/.*mega/i), { timeout: 8_000 });
    expect(search(r).place).toBeUndefined();
    expect(await folderHeading('MEGA')).toBeInTheDocument();
    expect(await screen.findByText('budget.xlsx')).toBeInTheDocument();
  }, 20_000);

  it('a service that is connected and not open is a place too: Open goes to its files', async () => {
    const r = await renderPage(page, { state: 'megaClosed', path: NEW });
    const mega = await placeIn('MEGA');
    expect(mega).toHaveAccessibleDescription('Not open yet');
    await userEvent.click(mega);
    await userEvent.click(await screen.findByRole('button', { name: 'Open' }));
    await waitFor(() => expect(search(r).ap).toMatch(/^\/mnt\/hoody\//), { timeout: 8_000 });
    expect(await screen.findByText('budget.xlsx')).toBeInTheDocument();
  }, 20_000);

  it('a person who went elsewhere while it opened is left there', async () => {
    // Each answer takes a moment, as on a real computer.
    const r = await renderPage(page, { state: 'megaTwoConnections', path: `/files?a=${HANDLE}&place=b%3A${'5e'.repeat(8)}`, latency: 'normal' });
    const go = await screen.findByRole('button', { name: 'Open' });
    await waitFor(() => expect(isOff(go)).toBe(false));
    await userEvent.click(go);
    await act(async () => { await r.router.navigate({ to: `/files?a=${HANDLE}&tab=transfers` as never }); });
    const closed = async () => (await placesNamed('MEGA')).filter((x) => /Not open yet|Opening/.test(x.textContent ?? '')).length;
    const was = await closed();
    expect(was).toBeGreaterThan(0);
    // It is open now, and the person still where they went.
    await waitFor(async () => expect(await closed()).toBeLessThan(was), { timeout: 10_000 });
    expect(search(r).tab).toBe('transfers');
    expect(search(r).ap).toBeUndefined();
  }, 20_000);

  it('and so is one who went elsewhere while a folder closed', async () => {
    const r = await renderPage(page, { state: 'placesDiskFull', path: `/files?a=${HANDLE}&place=m%3Amount_${'9a'.repeat(16)}`, latency: 'normal' });
    const go = await screen.findByRole('button', { name: 'Stop showing…' });
    await waitFor(() => expect(isOff(go)).toBe(false));
    await userEvent.click(go);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Stop showing' }));
    await act(async () => { await r.router.navigate({ to: `/files?a=${HANDLE}&tab=transfers` as never }); });
    await waitFor(async () => expect((await placesNamed('MEGA'))[0]).toHaveAccessibleDescription('Not open yet'), { timeout: 8_000 });
    expect(search(r)).toMatchObject({ tab: 'transfers' });
    expect(search(r).place).toBeUndefined();
  }, 20_000);

  it('offers another computer and the PC beside cloud storage', async () => {
    const r = await renderPage(page, { state: 'placesNone', path: `/files?a=${HANDLE}&place=add` });
    const cedar = await screen.findByRole('button', { name: 'Pick a folder on cedar' });
    expect(within(cedar.closest('li')!).getByText('Running')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Bring files from your PC/ }));
    await waitFor(() => expect(search(r).tab).toBe('pc'));
  });
});

describe('managing a place', () => {
  it('shows what it is once, closes it and stays on it', async () => {
    // A state of its own: the fake storage remembers what is closed for the rest of this file.
    const r = await renderPage(page, { state: 'megaOpen', path: `/files?a=${HANDLE}&ap=${encodeURIComponent(MEGA_FIRST)}` });
    await userEvent.click(await screen.findByRole('button', { name: 'More' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Manage' }));
    await heading('MEGA');
    expect(screen.getByText(ADA, { selector: 'dd *, dd' })).toBeInTheDocument();
    expect(isOff(screen.getByRole('button', { name: 'Remove…' }))).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Stop showing…' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Stop showing' }));
    await waitFor(() => expect(search(r).place).toMatch(/^b:/));
    expect(await screen.findByRole('button', { name: 'Open' })).toBeInTheDocument();
    await waitFor(() => expect(isOff(screen.getByRole('button', { name: 'Remove…' }))).toBe(false));
  });

  it('the path of the folder is one short line; a press shows it whole, and Copy gives it whole', async () => {
    await renderPage(page, { state: 'placesFive', path: `/files?a=${HANDLE}&place=m%3Amount_${'9a'.repeat(16)}` });
    const path = await screen.findByRole('button', { name: MEGA_FIRST });
    expect(path).toHaveAttribute('aria-expanded', 'false');
    expect(path.textContent).toMatch(/^\/hoody\/…\/ada-example-com.*…/);
    await userEvent.click(path);
    expect(path).toHaveAttribute('aria-expanded', 'true');
    expect(path).toHaveTextContent(MEGA_FIRST);
    await userEvent.click(screen.getByRole('button', { name: /^Copy Folder on atlas/ }));
    expect(await navigator.clipboard.readText()).toBe(MEGA_FIRST);
    await userEvent.click(path);
    expect(path.textContent).toContain('…');
  });

  it('a path that fits stands as it is', async () => {
    await renderPage(page, { state: 'placesFive', path: `/files?a=${HANDLE}&ap=${encodeURIComponent('/hoody/shares/photos-7e5d9c1b')}` });
    await userEvent.click(await screen.findByRole('button', { name: 'More' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Manage' }));
    expect(await screen.findByText('/hoody/shares/photos-7e5d9c1b', { selector: 'dd, dd *' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '/hoody/shares/photos-7e5d9c1b' })).toBeNull();
  });

  it('one storage open twice is two places told apart in words, and one more folder can have a name of the person’s own', async () => {
    const r = await renderPage(page, { state: 'megaTwice', path: NEW });
    const both = await within(await places()).findAllByRole('link', { name: 'MEGA' });
    await waitFor(() => expect(both.map((x) => x.textContent)).toEqual([expect.stringMatching(new RegExp(`${ADA} on MEGA$`)), expect.stringMatching(new RegExp(`${ADA} on MEGA 2$`))]));
    await userEvent.click(both[0]!);
    await userEvent.click(await screen.findByRole('button', { name: 'More' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Manage' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Open under a name…' }));
    const drawer = await screen.findByRole('dialog');
    const name = within(drawer).getByRole('textbox', { name: /^Folder name/ });
    await userEvent.clear(name);
    await userEvent.type(name, 'Holiday');
    await userEvent.click(within(drawer).getByRole('button', { name: 'Open as folder' }));
    await waitFor(() => expect(search(r).ap).toMatch(/^\/mnt\/hoody\/holiday-[0-9a-f]{16}$/), { timeout: 8_000 });
    expect(await folderHeading('Holiday')).toBeInTheDocument();
    expect(await placeIn('Holiday')).toHaveAttribute('aria-current', 'page');
  }, 20_000);

  it('a place that is gone says so', async () => {
    await renderPage(page, { state: 'placesMega', path: `/files?a=${HANDLE}&place=m%3Amount_gone` });
    expect(await screen.findByText('This place is gone')).toBeInTheDocument();
  });
});

describe('folders shared between the person’s computers', () => {
  it('none: what it is good for and the way to start, no empty list', async () => {
    await renderPage(page, { state: 'placesNone', path: `/files?a=${HANDLE}&place=shared` });
    expect(await screen.findByRole('heading', { name: 'One folder, two computers' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Share a folder' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('list', { name: 'Every shared folder' })).toBeNull();
  });

  it('one: a single list, of every computer, holds it', async () => {
    await renderPage(page, { state: 'placesFive', path: `/files?a=${HANDLE}&place=shared` });
    const all = await screen.findByRole('list', { name: 'Every shared folder' });
    expect(within(all).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: '1 folder shared' })).toBeInTheDocument();
    expect(screen.queryByText('One folder, two computers')).toBeNull();
  });
});

describe('on a phone the list and what is open take turns', () => {
  const phone = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: /width|coarse/.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));

  // The way to the list is the first entry of the page's "...".
  const back = async () => {
    const head = (await screen.findByRole('heading', { level: 1 })).closest('header')!;
    await userEvent.click(await within(head).findByRole('button', { name: /^More/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'All places' }));
  };

  it('opens where the person was last; the places are one press away, and Back leads into the folder again', async () => {
    phone();
    const r = await renderPage(page, { state: 'placesMega', path: `/files?a=${HANDLE}&ap=${encodeURIComponent(MEGA_FIRST)}` });
    expect(await screen.findByText('budget.xlsx')).toBeInTheDocument();
    await act(async () => { r.router.history.push('/files'); await r.router.load(); });
    await waitFor(() => expect(search(r)).toMatchObject({ a: HANDLE, ap: MEGA_FIRST }));
    expect(await folderHeading('MEGA')).toBeInTheDocument();
    await back();
    expect(await heading('Files')).toBeInTheDocument();
    expect(search(r)).toMatchObject({ place: 'list', ap: MEGA_FIRST });
    expect(screen.queryByText('budget.xlsx')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Places' })).toBeNull();
    await act(async () => { r.router.history.back(); await r.router.load(); });
    expect(await screen.findByText('budget.xlsx')).toBeInTheDocument();
    expect(search(r).place).toBeUndefined();
  });

  it('a first visit opens the home folder; a place opened from the list has the way back to it', async () => {
    phone();
    const r = await renderPage(page, { state: 'placesMega', path: '/files' });
    expect(await folderHeading('Home folder')).toBeInTheDocument();
    await back();
    await heading('Files');
    await userEvent.click(await screen.findByRole('link', { name: 'MEGA' }));
    expect(await folderHeading('MEGA')).toBeInTheDocument();
    expect(search(r).place).toBeUndefined();
    expect(screen.queryByRole('link', { name: 'Google Drive' })).toBeNull();
    await back();
    await userEvent.click(await screen.findByRole('link', { name: 'Add a place' }));
    expect(await heading('Add a place')).toBeInTheDocument();
    await back();
    expect(await heading('Files')).toBeInTheDocument();
  });

  it('every row of the list that leads somewhere has its arrow, and one that only does something has none', async () => {
    phone();
    await renderPage(page, { state: 'placesFive', path: `/files?a=${HANDLE}&place=list` });
    await heading('Files');
    const group = within(await screen.findByRole('group', { name: 'atlas' }));
    await group.findByRole('link', { name: 'MEGA' });
    const list = document.querySelector('[data-list-alone]')!;
    const arrow = (x: Element) => x.lastElementChild?.matches('svg[data-icon-mirror]');
    const links = [...list.querySelectorAll('a')];
    expect(links.length).toBeGreaterThan(9);
    expect(links.filter((x) => !arrow(x)).map((x) => x.textContent)).toEqual([]);
    expect([...list.querySelectorAll('button')].filter(arrow)).toEqual([]);
  });

  it.each([['Shared folders', 'place=shared'], ['Add a place', 'place=add'], ['Transfers', 'tab=transfers']])('%s has the way to the list too', async (name, at) => {
    phone();
    const r = await renderPage(page, { state: 'placesFive', path: `/files?a=${HANDLE}&${at}` });
    await heading(name);
    await back();
    await waitFor(() => expect(search(r).place).toBe('list'));
  });

  it('beside the page the list has no arrows, and its own address shows the folder', async () => {
    const r = await renderPage(page, { state: 'placesMega', path: `/files?a=${HANDLE}&ap=${encodeURIComponent(MEGA_FIRST)}&place=list` });
    expect(await screen.findByText('budget.xlsx')).toBeInTheDocument();
    expect(await placeIn('MEGA')).toHaveAttribute('aria-current', 'page');
    expect((await places()).querySelector('a svg[data-icon-mirror]')).toBeNull();
    await act(async () => { r.router.history.push('/files?place=list'); await r.router.load(); });
    await waitFor(() => expect(search(r)).toMatchObject({ a: HANDLE, ap: MEGA_FIRST }));
  });
});

describe('the functions the page always had', () => {
  it('Transfers and Use from your PC open at their addresses (the Hub’s menu leads there), two panes stay a press away', async () => {
    const r = await renderPage(page, { state: 'placesMega', path: NEW });
    await userEvent.click(await screen.findByRole('button', { name: 'Two panes' }));
    expect(await screen.findByRole('region', { name: 'Right pane' })).toBeInTheDocument();
    const to = (tab: 'transfers' | 'pc') => act(async () => { r.router.history.push(tabHref(search(r), tab)); await r.router.load(); });
    await to('transfers');
    await waitFor(() => expect(search(r).tab).toBe('transfers'));
    expect(await screen.findByText('Nothing is moving')).toBeInTheDocument();
    await to('pc');
    expect(await heading('Use from your PC')).toBeInTheDocument();
  });

  it('its questions stand behind the "?" of the head', async () => {
    await renderPage(page, { state: 'placesMega', path: NEW });
    await userEvent.click(await screen.findByRole('button', { name: 'Questions' }));
    expect(await screen.findByText(filesWords['faq.storageUploadWait.q'])).toBeInTheDocument();
    expect(screen.getByText(filesWords['faq.storageConnect.q'])).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
  });

  it('a link to the Storage tab there was lands on the storage there is, and on adding one where there is none', async () => {
    await renderPage(page, { state: 'placesMega', path: `/files?a=${HANDLE}&tab=storage` });
    expect(await screen.findByText('About this place')).toBeInTheDocument();
    expect(await heading('MEGA')).toBeInTheDocument();
  });

  it('the page before stands under its own address', async () => {
    await renderPage(page, { state: 'placesMega', path: `/files?files=old&a=${HANDLE}` });
    expect(await screen.findByRole('tab', { name: 'Storage' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Places' })).toBeNull();
  });
});

describe('the rules', () => {
  it('a folder belongs to the innermost place that holds it', () => {
    const roots = [{ computer: 'a', path: '/', name: 'top' }, { computer: 'a', path: '/home/ada', name: 'home' }, { computer: 'a', path: '/hoody/m/x', name: 'x' }];
    expect(rootOf(roots, 'a', '/home/ada/projects')?.name).toBe('home');
    expect(rootOf(roots, 'a', '/home/adam')?.name).toBe('top');
    expect(rootOf(roots, 'a', '/hoody/m/x')?.name).toBe('x');
    expect(rootOf(roots, 'b', '/home/ada')).toBeUndefined();
  });

  it('the addresses keep the panes and drop what the other page needs', () => {
    const q = { a: 'atlas.00a1', ap: '/etc', b: 'cedar.00c3', tab: 'pc', place: 'add', share: '/srv' };
    expect(pageHref(q, 'shared')).toBe('/files?a=atlas.00a1&ap=%2Fetc&b=cedar.00c3&place=shared');
    expect(tabHref(q, 'transfers')).toBe('/files?a=atlas.00a1&ap=%2Fetc&b=cedar.00c3&tab=transfers');
    expect(listHref(q)).toBe('/files?a=atlas.00a1&ap=%2Fetc&b=cedar.00c3&place=list');
    expect(placesOn(q)).toBe(true);
    expect(placesOn({ files: 'old' })).toBe(false);
  });

  it('a waiting file is counted once, for the folder it was written to or else for its storage', () => {
    const h = (o: Partial<Held>) => ({ id: 'x', backend: 'B', mount: '', state: 'pending', since: 0, files: 2, incomplete: 0, bytes: 1, deliverable: true, lastFailed: false, reasons: {}, ...o }) as Held;
    const m = { id: 'M1', backend: 'B' } as Mount, n = { id: 'M2', backend: 'B' } as Mount;
    const held = [h({ mount: 'M1' }), h({ mount: 'closed', files: 5 }), h({ mount: 'M2', files: 1 })];
    const backend = { id: 'B', type: 'mega', user: '', mountPaths: [] };
    expect(waitingOf(held, { backend, mount: m, first: true }, [m, n])).toBe(7);
    expect(waitingOf(held, { backend, mount: n, first: false }, [m, n])).toBe(1);
  });

  it('marks and the disk', () => {
    expect(serviceIcon('drive')).toBe('google');
    expect(serviceIcon('mega')).toBe('database');
    expect(diskNearlyFull({ used: 90, total: 100 })).toBe(true);
    expect(diskNearlyFull({ used: 89, total: 100 })).toBe(false);
    expect(diskNearlyFull('reading')).toBe(false);
    expect(diskNearlyFull({ used: 5, total: 0 })).toBe(false);
  });
});
