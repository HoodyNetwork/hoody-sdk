// The list of places as something to rely on: every place stays where it is whatever is open; one look says what
// waits to be uploaded, and never more than the computers have said; and the list can be folded to a strip.
// drawn: which row of the places is marked and where its press leads is only known to the drawn page
import { computerHandle, fixtureWorld } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';
import { fivePlaces, MEGA_FIRST } from '../places.fixtures';
import { storageRules } from '../storage/fixtures';
import type { Held, Mount } from '../storage/logic';
import type { Batch } from '../uploadRun';
import { inOrder, NO_UPLOADS, sentHere, standingOf, TOLD_MS, toldBy, uploadsAt, type Asked, type Place, type Uploads } from './places.pure';

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const HANDLE = computerHandle(ATLAS);
const NEW = `/files?a=${HANDLE}&ap=%2Fhome%2Fada`;

// The page's own code comes with the first address that asks for it: on a busy machine that alone outlasts a test's wait.
beforeAll(async () => { await import('./PlacesPage'); }, 600_000);
beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); document.getElementById('hub-main')?.remove(); });

type Page = Awaited<ReturnType<typeof renderPage>>;
const search = (r: Page) => r.router.state.location.search as Record<string, string>;
const places = () => screen.findByRole('navigation', { name: 'Places' });
const placeIn = async (name: string | RegExp) => within(await places()).findByRole('link', { name });
const goTo = (r: Page, href: string) => act(async () => { r.router.history.push(href); await r.router.load(); });
/** A link's name: its label, without what only decorates or describes it. */
const nameOf = (link: HTMLElement): string => {
  const own = link.cloneNode(true) as HTMLElement;
  own.querySelectorAll('[aria-hidden=true], [hidden]').forEach((x) => x.remove());
  return link.getAttribute('aria-label') ?? own.textContent ?? '';
};
/** Every link of the list by name, from the top down (the line about uploads aside). */
const names = async () => within(await places()).getAllByRole('link').filter((x) => !x.closest('[data-uploads]')).map(nameOf);
const uploadsLine = async () => (await places()).querySelector<HTMLElement>('[data-uploads] a')!;
/** What the line about uploads says, whole. */
const says = async () => { const x = await uploadsLine(); return `${nameOf(x)} | ${document.getElementById(x.getAttribute('aria-describedby') ?? '')?.textContent ?? ''}`; };
const plain = (s: string) => s.replace(/[\u2066-\u2069]/g, '');

const FIVE = ['Home folder', 'Disk of atlas', 'Google Drive', 'MEGA', 'Backups', 'photos', 'Shared folders', 'Add a place', 'cedar', 'fjord'];

describe('every place stays, in the same order, whatever is open', () => {
  it('each place, each page about places and both tabs leave the list as it is', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: NEW });
    await placeIn('photos');
    expect(await names()).toEqual(FIVE);
    for (const name of FIVE.filter((x) => x !== 'cedar' && x !== 'fjord')) {
      const was = r.router.state.location.href;
      await userEvent.click(await placeIn(name));
      await waitFor(async () => expect(await placeIn(name)).toHaveAttribute('aria-current', 'page'));
      if (name !== 'Home folder') expect(r.router.state.location.href).not.toBe(was);
      expect(await names(), `after opening ${name}`).toEqual(FIVE);
    }
  }, 180_000);

  it('another computer opens under its own name: nothing above or below it goes, and the first computer stays first', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: NEW });
    await placeIn('photos');
    await userEvent.click(await placeIn('cedar'));
    await waitFor(() => expect(search(r).a).toMatch(/^cedar\./));
    const at = FIVE.indexOf('cedar') + 1;
    await waitFor(async () => expect(await names()).toEqual([...FIVE.slice(0, at), 'Home folder', 'Disk of cedar', 'Add a place', ...FIVE.slice(at)]));
    // Back on the first computer the second one's places stay too, for this visit.
    await userEvent.click(await placeIn('MEGA'));
    await waitFor(() => expect(search(r)).toMatchObject({ a: HANDLE, ap: MEGA_FIRST }));
    expect(await names()).toEqual([...FIVE.slice(0, at), 'Home folder', 'Disk of cedar', 'Add a place', ...FIVE.slice(at)]);
    // A place of the computer that is not open leads to that computer.
    const group = within(await places()).getByRole('group', { name: 'cedar' });
    await userEvent.click(within(group).getByRole('link', { name: 'Add a place' }));
    await waitFor(() => expect(search(r)).toMatchObject({ place: 'add', a: expect.stringMatching(/^cedar\./) as string }));
  }, 90_000);

  it('the order is the list’s own, not the one the computer happens to answer in', async () => {
    const turned = { backends: [...fivePlaces.backends!].reverse(), mounts: [...fivePlaces.mounts!].reverse() };
    await renderPage(page, { state: 'placesFive', path: NEW, rules: storageRules({ seed: turned, seedOnly: ATLAS.id }) });
    await placeIn('photos');
    expect(await names()).toEqual(FIVE);
  });
});

describe('one look says what waits', () => {
  it('a file that could not be uploaded stands over the list, with its place; each place concerned has its mark', async () => {
    const r = await renderPage(page, { state: 'placesUploads', path: NEW });
    // One that failed and one that was stopped: neither is there, and one number says so.
    await waitFor(async () => expect(plain(await says())).toBe('2 files not uploaded yet | MEGA on atlas'));
    expect(await placeIn('MEGA')).toHaveAccessibleDescription('2 files not uploaded yet');
    expect((await placeIn('MEGA')).querySelector('[data-sign=warn]')).not.toBeNull();
    expect((await placeIn('Google Drive')).querySelector('[data-sign=upload]')).not.toBeNull();
    expect(await placeIn('Google Drive')).toHaveAccessibleDescription('3 files uploading');
    // Every place has its own sign; only a mark says that something waits.
    expect((await placeIn('Home folder')).querySelector('[data-sign=warn], [data-sign=upload]')).toBeNull();
    // It leads to where something can be done about it.
    await userEvent.click(await uploadsLine());
    await waitFor(() => expect(search(r).place).toBe(`m:mount_${'9a'.repeat(16)}`));
  });

  it('a place whose uploads are not known says so, and never that it is synced', async () => {
    await renderPage(page, { state: 'placesUploads', path: NEW });
    const backups = await placeIn('Backups');
    await waitFor(() => expect(backups).toHaveAccessibleDescription(/uploads not known$/));
    expect(within(await places()).queryByText(/Synced/)).toBeNull();
  });
});

describe('the list gives room', () => {
  const region = (px: number) => { const el = document.createElement('div'); el.id = 'hub-main'; Object.defineProperty(el, 'clientWidth', { value: px }); document.body.append(el); };

  it('more than five places: one line each, the rest on hover and focus, and where a folder comes from stays in sight', async () => {
    await renderPage(page, { state: 'placesFive', path: NEW });
    const mega = await placeIn('MEGA');
    const photos = await placeIn('photos');
    await waitFor(() => expect(mega).toHaveAttribute('data-shown', 'brief'));
    expect(mega).toHaveAccessibleDescription('ada@example.com');
    expect(within(photos).getByText('From cedar', { ignore: '[hidden]' })).toBeVisible();
    (await placeIn('Google Drive')).focus();
    await userEvent.tab();
    expect(mega).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('ada@example.com');
  });

  it('few places are drawn the same: the list looks alike on every computer', async () => {
    await renderPage(page, { state: 'placesMega', path: NEW });
    await waitFor(async () => expect(await placeIn('MEGA')).toHaveAccessibleDescription('ada@example.com'));
    expect(await placeIn('MEGA')).toHaveAttribute('data-shown', 'brief');
  });

  it('and so does every place where nothing hovers: on a phone the second line has no other way to be read', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: /width|coarse|hover: none/.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));
    await renderPage(page, { state: 'placesFive', path: '/files?place=list' });
    const mega = await screen.findByRole('link', { name: 'MEGA' });
    await screen.findByRole('link', { name: 'photos' });
    expect(within(mega).getByText('ada@example.com')).toBeVisible();
    expect(mega).toHaveAttribute('data-shown', 'full');
    expect(screen.queryByRole('button', { name: 'Fold the list' })).toBeNull();
  });

  it('folds to a strip and stays so; every place is still one press away, named', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: NEW });
    await placeIn('photos');
    await userEvent.click(within(await places()).getByRole('button', { name: 'Fold the list' }));
    await waitFor(async () => expect(await placeIn('MEGA')).toHaveAttribute('data-shown', 'mark'));
    expect(await names()).toEqual(FIVE);
    (await placeIn('Google Drive')).focus();
    await userEvent.tab();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('MEGA');
    await userEvent.click(await placeIn('MEGA'));
    await waitFor(() => expect(search(r).ap).toBe(MEGA_FIRST));
    // Another visit finds it as it was left.
    await goTo(r, `/files?files=old&a=${HANDLE}&tab=transfers`);
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Places' })).toBeNull());
    await goTo(r, NEW);
    await waitFor(async () => expect(await placeIn('MEGA')).toHaveAttribute('data-shown', 'mark'));
    await userEvent.click(within(await places()).getByRole('button', { name: 'Unfold the list' }));
    await waitFor(async () => expect(await placeIn('MEGA')).toHaveAttribute('data-shown', 'brief'));
  }, 90_000);

  it('folds by itself in two panes where names would be cut, opens when asked, and comes back with one pane', async () => {
    region(1200);
    await renderPage(page, { state: 'placesFive', path: NEW });
    await waitFor(async () => expect(await placeIn('MEGA')).toHaveAttribute('data-shown', 'brief'));
    const both = async () => userEvent.click(await screen.findByRole('button', { name: /^(One pane|Two panes)$/ }));
    await both();
    await waitFor(async () => expect(await placeIn('MEGA')).toHaveAttribute('data-shown', 'mark'));
    await userEvent.click(within(await places()).getByRole('button', { name: 'Unfold the list' }));
    await waitFor(async () => expect(await placeIn('MEGA')).toHaveAttribute('data-shown', 'brief'));
    await both();
    await both();
    await waitFor(async () => expect(await placeIn('MEGA')).toHaveAttribute('data-shown', 'mark'));
    await both();
    await waitFor(async () => expect(await placeIn('MEGA')).toHaveAttribute('data-shown', 'brief'));
  }, 90_000);

  it('stays open in two panes where there is room for both', async () => {
    region(1700);
    await renderPage(page, { state: 'placesFive', path: `${NEW}&panes=two` });
    await placeIn('photos');
    await waitFor(async () => expect(await placeIn('MEGA')).toHaveAttribute('data-shown', 'brief'));
  });
});

describe('the rules', () => {
  const mount = (o: { status?: string; state?: 'idle' | 'busy' | 'unknown'; dirty?: number; pending?: number | null } = {}): Mount => ({
    id: 'M', backend: 'B', path: '/m', label: '', status: o.status ?? 'active', error: '',
    delivery: { auto: true, waitsOn: '', pending: o.pending === null ? null : { count: o.pending ?? 0, bytes: 0 }, uploads: o.state === 'unknown' ? null : { state: o.state ?? 'idle', dirty: o.dirty ?? 0, open: 0 } },
  });
  const held = (o: Partial<Held>): Held => ({ id: 'x', backend: 'B', mount: 'M', state: 'pending', since: 0, files: 1, incomplete: 0, bytes: 1, deliverable: true, lastFailed: false, reasons: {}, ...o });
  const backend = { id: 'B', type: 'mega', user: '', mountPaths: [] };
  const at = (m: Mount | undefined, items: readonly Held[], list: 'yes' | 'reading' | 'no' = 'yes') => uploadsAt({ items, told: list }, { backend, mount: m, first: true }, m ? [m] : []);

  it.each<[string, Uploads, Partial<Uploads>]>([
    ['an open folder at rest', at(mount(), []), { told: 'yes' }],
    ['one that is being written to', at(mount({ state: 'busy', dirty: 2 }), []), { moving: 2, busy: true }],
    ['a delivery on its way', at(mount(), [held({ state: 'delivering', files: 4 })]), { moving: 4 }],
    ['the same files are not counted twice', at(mount({ state: 'busy', dirty: 4 }), [held({ state: 'uploading', files: 4 })]), { moving: 4, busy: true }],
    ['an upload that kept failing', at(mount({ pending: 3 }), [held({ files: 3, reasons: { upload_failing: 2, stopped_by_request: 1 } })]), { failed: 2, held: 1 }],
    ['a delivery that ended early', at(mount({ pending: 2 }), [held({ files: 2, lastFailed: true })]), { failed: 2 }],
    ['a folder that counts files the list does not show yet', at(mount({ pending: 2 }), []), { held: 2 }],
    ['a folder that does not say', at(mount({ state: 'unknown' }), []), { told: 'no' }],
    ['a folder that does not say, with files held', at(mount({ state: 'unknown' }), [held({ files: 2 })]), { held: 2, told: 'no' }],
    ['a storage that is not open, its list read', at(undefined, []), { told: 'yes' }],
    ['a storage that is not open, its list on its way', at(undefined, [], 'reading'), { told: 'reading' }],
    ['a storage that is not open, its list unread', at(undefined, [], 'no'), { told: 'no' }],
    ['a folder that is not working', at(mount({ status: 'error' }), [], 'yes'), { told: 'no' }],
  ])('%s', (_, got, want) => { expect(got).toEqual({ ...NO_UPLOADS, busy: want.busy ?? false, ...want }); });

  it('a read tells only while its last try went well, whole and not long ago', () => {
    const read = (o: Partial<Parameters<typeof toldBy>[0]>) => toldBy({ data: { complete: true }, isError: false, dataUpdatedAt: 1_000_000, ...o }, 1_000_000 + TOLD_MS);
    expect(read({})).toBe('yes');
    expect(read({ dataUpdatedAt: 999_999 })).toBe('reading');
    expect(read({ data: undefined, dataUpdatedAt: 0 })).toBe('reading');
    expect(read({ isError: true })).toBe('no');
    expect(read({ data: { complete: false } })).toBe('no');
    // An open folder says how it stands only as well as the list of folders was read.
    const m = mount();
    expect(uploadsAt({ items: [], told: 'yes' }, { backend, mount: m, first: true }, [m], 'no').told).toBe('no');
    expect(uploadsAt({ items: [], told: 'yes' }, { backend, mount: m, first: true }, [m], 'reading').told).toBe('reading');
  });

  it('what this tab sends counts for the place its folder is in', () => {
    const batch = (phase: Batch['phase'], ...states: Batch['items'][number]['state'][]): Batch => ({ id: 'b', computer: 'c', computerName: 'c', folder: '/m/x', phase, items: states.map((state, i) => ({ i, as: 'f', size: 1, state })) });
    expect(sentHere([batch('running', 'done', 'sending', 'queued')])).toEqual({ ...NO_UPLOADS, moving: 2, busy: true });
    expect(sentHere([batch('ended', 'done', 'refused', 'taken', 'notSent')])).toEqual({ ...NO_UPLOADS, failed: 3 });
    expect(sentHere([batch('ended', 'unknown')])).toEqual({ ...NO_UPLOADS, told: 'no' });
    expect(sentHere([])).toEqual(NO_UPLOADS);
  });

  it('"nothing waits" holds only when every place that is there has answered', () => {
    const place = (name: string, up: Partial<Uploads>) => ({ key: name, name, up: { ...NO_UPLOADS, ...up } }) as Place;
    const asked = (state: Asked['state'], ...list: Place[]): Asked => ({ id: 'c', name: 'atlas', state, places: list, stray: NO_UPLOADS });
    const worst = (...a: Asked[]) => standingOf(a).worst;
    expect(worst(asked('ready', place('MEGA', {})))).toBe('none');
    expect(worst(asked('ready', place('MEGA', { told: 'no' })))).toBe('unknown');
    expect(worst(asked('ready', place('MEGA', { told: 'reading' })))).toBe('reading');
    expect(worst(asked('reading'))).toBe('reading');
    expect(worst(asked('failed'))).toBe('unknown');
    expect(worst(asked('asleep'))).toBe('unknown');
    expect(worst(asked('ready', place('MEGA', { told: 'no' }), place('Drive', { moving: 1 })))).toBe('moving');
    expect(worst(asked('ready', place('MEGA', { moving: 1 }), place('Drive', { held: 1 })))).toBe('held');
    expect(worst(asked('ready', place('MEGA', { held: 1 }), place('Drive', { failed: 1 })))).toBe('failed');
    expect(worst({ ...asked('ready', place('MEGA', {})), stray: { ...NO_UPLOADS, held: 2 } })).toBe('held');
    // Nothing connected, and the list of pending uploads could not be read: no place is there to say so, the computer is.
    expect(standingOf([{ ...asked('ready'), stray: { ...NO_UPLOADS, told: 'no' } }])).toMatchObject({ worst: 'unknown', silent: [{ computer: 'atlas' }] });
    // Then its places are not named beside it; a place that alone does not say is.
    expect(standingOf([{ ...asked('ready', place('MEGA', { told: 'no' })), stray: { ...NO_UPLOADS, told: 'no' } }]).silent).toEqual([{ computer: 'atlas' }]);
    expect(standingOf([asked('ready', place('MEGA', { told: 'no' }))]).silent).toEqual([{ computer: 'atlas', place: 'MEGA' }]);
    // Where the worst is: every place of it, on every computer.
    const two = standingOf([asked('ready', place('MEGA', { failed: 1 })), { ...asked('ready', place('Drive', { failed: 2 })), id: 'd', name: 'cedar' }]);
    expect(two).toMatchObject({ failed: 3, about: { computer: 'c' }, where: [{ computer: 'atlas', place: 'MEGA' }, { computer: 'cedar', place: 'Drive' }] });
  });

  it('storages stand by their kind, their account and their id, however the computer lists them', () => {
    const b = (id: string, type = 'mega', user = '') => ({ id, type, user, mountPaths: [] });
    const all = [b('d'), b('b', 'sftp'), b('c'), b('a', 'mega', 'ada'), b('e', 'drive')];
    expect(inOrder(all).map((x) => x.id)).toEqual(['e', 'c', 'd', 'a', 'b']);
    expect(inOrder([...all].reverse())).toEqual(inOrder(all));
  });
});
