// The rows of the new page show what the files are: a photo itself, everything else its sign in a tile; one short grey
// line; and what can't be opened last, under a title of its own. Small pictures are asked for sparingly.
// drawn: what a row says in place of its size and date, and its button, only shows in the drawn row
import { readFileSync } from 'node:fs';
import { answers, computerHandle, fixtureWorld, reply, type FixtureRequest } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';
import { imageDataUrl, ROW_THUMB_SIZE } from '../ro';
import { thumbRoutes } from '../ro.routes';
import filesWords from '../strings.en.json';
import { samplePhoto } from '../thumbs.fixtures';
import { AT_ONCE, forgetThumbs, thumbsOf, type Photo } from './thumbs';

const HANDLE = computerHandle(fixtureWorld.computers.find((c) => c.name === 'atlas')!);
const at = (path: string, rest = '') => `/files?a=${HANDLE}&ap=${encodeURIComponent(path)}${rest}`;
const HOME = '/home/ada';
const MEDIA = '/srv/media';
const plain = (s: string | null | undefined) => (s ?? '').replace(/[\u2066-\u2069]/g, '');

/** Every box is this wide, as a table hears it: narrow, its rows have two lines. */
const width = (px: number) => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(px);
  vi.stubGlobal('ResizeObserver', class {
    constructor(readonly hear: (x: { target: Element; contentRect: { width: number; height: number } }[]) => void) {}
    observe(target: Element) { this.hear([{ target, contentRect: { width: px, height: 600 } }]); }
    unobserve() {}
    disconnect() {}
  });
};
const phone = () => {
  width(358);
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: /width|coarse|hover: none/.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));
};
/** The browser's own watch over what is in sight, moved by hand. */
const eyes = () => {
  const all = new Map<Element, (seen: boolean) => void>();
  vi.stubGlobal('IntersectionObserver', class {
    readonly mine = new Set<Element>();
    constructor(readonly hear: (x: { isIntersecting: boolean }[]) => void) {}
    observe(el: Element) { this.mine.add(el); all.set(el, (seen) => this.hear([{ isIntersecting: seen }])); }
    unobserve(el: Element) { this.mine.delete(el); all.delete(el); }
    disconnect() { for (const el of this.mine) all.delete(el); }
    takeRecords() { return []; }
  });
  return (el: Element, seen: boolean) => act(async () => { all.get(el)?.(seen); });
};
/** Everything drawn is in sight at once. */
const allInSight = () => vi.stubGlobal('IntersectionObserver', class {
  constructor(readonly hear: (x: { isIntersecting: boolean }[]) => void) {}
  observe() { this.hear([{ isIntersecting: true }]); }
  unobserve() {}
  disconnect() {}
  takeRecords() { return []; }
});
const names = async () => { await screen.findByRole('table'); return screen.getAllByRole('row').map((x) => plain(x.textContent)); };
const place = (all: readonly string[], name: string) => all.findIndex((x) => x.includes(name));
const rowOf = async (name: string) => (await screen.findByText(name, { selector: 'span' }, { timeout: 60_000 })).closest<HTMLElement>('tr')!;

/** The pane's own List / Icons choice: in its toolbar, or in its view menu where that is tight. */
const showIcons = async () => {
  const radio = screen.queryByRole('radio', { name: filesWords['show.icons'] });
  if (radio) { await userEvent.click(radio); return; }
  await userEvent.click(screen.getByRole('button', { name: /view options/i }));
  await userEvent.click(await screen.findByRole('menuitemradio', { name: filesWords['show.icons'] }));
};

// The page's own code comes with the first address that asks for it: on a busy machine that alone outlasts a test's wait.
beforeAll(async () => { await import('./PlacesPage'); }, 600_000);
beforeEach(() => { resetFiles(); forgetThumbs(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

/** Lets what was asked for be answered. */
const later = () => new Promise((done) => setTimeout(done, 0));

describe('a folder of photos', () => {
  it('shows the photos themselves, each asked for once and small', async () => {
    const sizes: string[] = [];
    const paths: string[] = [];
    allInSight();
    const answer = (r: FixtureRequest) => { sizes.push(String(r.query.size)); paths.push(r.path); return answers.bytes(samplePhoto(0), 'image/png'); };
    await renderPage(page, { state: 'thumbsOn', path: at(MEDIA), rules: thumbRoutes.map((x) => reply(x, answer)) });
    const row = await rowOf('photo-001.jpg');
    await waitFor(() => expect(within(row).getAllByRole('img', { name: 'Image' })[0]!.tagName).toBe('IMG'), { timeout: 10_000 });
    expect(new Set(sizes)).toEqual(new Set([ROW_THUMB_SIZE]));
    expect(new Set(paths).size).toBe(paths.length);
  }, 90_000);

  it.each(['thumbsBroken', 'many'])('keeps the sign where the answer is no picture, or small pictures are off (%s)', async (state) => {
    allInSight();
    await renderPage(page, { state, path: at(MEDIA) });
    const row = await rowOf('photo-001.jpg');
    for (let i = 0; i < 20; i += 1) await act(later);
    expect(row.querySelector('img')).toBeNull();
    expect(row.querySelector('[data-file-tile] svg')).not.toBeNull();
  }, 90_000);

  it('asks only for what is in sight', async () => {
    const see = eyes();
    const asked: string[] = [];
    await renderPage(page, { state: 'thumbsOn', path: at(MEDIA), rules: thumbRoutes.map((x) => reply(x, (r) => { asked.push(r.path); return answers.bytes(samplePhoto(0), 'image/png'); })) });
    const row = await rowOf('photo-007.jpg');
    expect(asked).toEqual([]);
    await see(row.querySelector('[data-file-tile]')!, true);
    await waitFor(() => expect(row.querySelector('img')).not.toBeNull());
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain('photo-007.jpg');
  }, 90_000);

  it('Icons shows the photos too, asked for the same way: in sight only, once, and none again after the list had them', async () => {
    const see = eyes();
    const asked: string[] = [];
    await renderPage(page, { state: 'thumbsOn', path: at(MEDIA), rules: thumbRoutes.map((x) => reply(x, (r) => { asked.push(`${r.path} ${String(r.query.size)}`); return answers.bytes(samplePhoto(0), 'image/png'); })) });
    const inList = await rowOf('photo-007.jpg');
    await see(inList.querySelector('[data-file-tile]')!, true);
    await waitFor(() => expect(inList.querySelector('img')).not.toBeNull());
    await showIcons();
    const tile = (name: string) => screen.getAllByRole('row').find((x) => plain(x.textContent).includes(name))!;
    await waitFor(() => expect(tile('photo-007.jpg').querySelector('[data-file-tile=art] img')).not.toBeNull());
    expect(asked).toHaveLength(1);
    // One that was never in sight keeps its sign until it is.
    expect(tile('photo-008.jpg').querySelector('[data-file-tile=art] img')).toBeNull();
    expect(tile('photo-008.jpg').querySelector('[data-file-tile=art] svg')).not.toBeNull();
    await see(tile('photo-008.jpg').querySelector('[data-file-tile=art]')!, true);
    await waitFor(() => expect(tile('photo-008.jpg').querySelector('[data-file-tile=art] img')).not.toBeNull());
    expect(asked).toHaveLength(2);
    expect(asked[1]).toMatch(new RegExp(`photo-008\\.jpg ${ROW_THUMB_SIZE}$`));
  }, 90_000);

  it('the page before asks for none', async () => {
    const asked: string[] = [];
    await renderPage(page, { state: 'thumbsOn', path: `/files?files=old&a=${HANDLE}&ap=${encodeURIComponent(MEDIA)}`, rules: thumbRoutes.map((x) => reply(x, (r) => { asked.push(r.path); return answers.refused(403, 'ACCESS_FORBIDDEN'); })) });
    const row = await rowOf('photo-001.jpg');
    expect(row.querySelector('[data-file-tile], img')).toBeNull();
    expect(asked).toEqual([]);
  }, 90_000);
});

describe('asking for small pictures', () => {
  const photo = (n: number): Photo => ({ path: `/p/${n}.jpg`, size: n, modified: 1 });
  const desk = () => {
    const out: { path: string; signal: AbortSignal; ok: (x: string | null) => void; no: (e: unknown) => void }[] = [];
    return { out, read: (path: string, signal: AbortSignal) => new Promise<string | null>((ok, no) => { out.push({ path, signal, ok, no }); }) };
  };

  it('is one alone first, then a few at a time', async () => {
    const { out, read } = desk();
    const t = thumbsOf('c|/p', read);
    const got: string[] = [];
    for (let i = 0; i < 9; i += 1) t.ask(photo(i), (url) => got.push(url));
    expect(out).toHaveLength(1);
    out[0]!.ok('data:0');
    await later();
    expect(got).toEqual(['data:0']);
    expect(out).toHaveLength(1 + AT_ONCE);
    out[1]!.ok(null);
    await later();
    expect(out).toHaveLength(2 + AT_ONCE);
    expect(t.has(photo(0))).toBe('data:0');
    expect(t.has(photo(1))).toBeNull();
  });

  it('ends for the folder after a 403, also when it is opened again', async () => {
    const { out, read } = desk();
    const t = thumbsOf('c|/p', read);
    for (let i = 0; i < 5; i += 1) t.ask(photo(i), () => undefined);
    out[0]!.no({ status: 403 });
    await later();
    t.ask(photo(8), () => undefined);
    thumbsOf('c|/p', read).ask(photo(9), () => undefined);
    expect(out).toHaveLength(1);
    thumbsOf('c|/other', read).ask(photo(9), () => undefined);
    expect(out).toHaveLength(2);
  });

  it('a row that left before its turn is never asked for; leaving the folder cuts what is out', async () => {
    const { out, read } = desk();
    const t = thumbsOf('c|/p', read);
    const got: string[] = [];
    t.ask(photo(0), (url) => got.push(url));
    const back = t.ask(photo(1), () => undefined);
    t.ask(photo(2), () => undefined);
    back();
    out[0]!.ok('data:0');
    await later();
    expect(out.map((x) => x.path)).toEqual(['/p/0.jpg', '/p/2.jpg']);
    t.stop();
    expect(out[1]!.signal.aborted).toBe(true);
    out[1]!.ok('data:2');
    await later();
    expect(t.has(photo(2))).toBeUndefined();
    expect(got).toEqual(['data:0']);
  });

  it('the sample photos are pictures', () => {
    for (let i = 0; i < 12; i += 1) expect(imageDataUrl(samplePhoto(i))).toMatch(/^data:image\/png/);
  });
});

describe('what can’t be opened', () => {
  it.each(['', '&asort=-name', '&asort=-size', '&asort=modified'])('stands last, under its own title, in every order (%s)', async (sort) => {
    await renderPage(page, { state: 'placesFive', path: at(HOME, sort) });
    await rowOf('notes.txt');
    const all = await names();
    const title = place(all, "Can't be opened here");
    expect(title).toBeGreaterThan(Math.max(place(all, 'notes.txt'), place(all, 'projects'), place(all, 'report.pdf')));
    for (const x of ['caf', 'odd%dir', 'bell']) expect(place(all, x)).toBeGreaterThan(title);
    expect(all).toHaveLength(title + 4);
  }, 90_000);

  it('has a warning sign and one short reason, and no such title stands where all can be opened', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: at(HOME) });
    expect(plain((await rowOf('odd%dir')).textContent)).toContain("The Hub can't open names with %.");
    r.unmount();
    await renderPage(page, { state: 'placesFive', path: at('/srv/app') });
    await rowOf('server.js');
    expect(screen.queryByText("Can't be opened here")).toBeNull();
  }, 90_000);
});

describe('on a phone', () => {
  it('a row is its tile, its name and one short line: the date, then the size', async () => {
    phone();
    await renderPage(page, { state: 'placesFive', path: at(HOME) });
    const row = await rowOf('notes.txt');
    expect(row.querySelector('[data-file-tile=large]')).not.toBeNull();
    const text = plain(row.textContent);
    expect(text).toMatch(/Oct \d+, 2025.*1\.2\sKB/);
    expect(text).not.toMatch(/\d:\d\d|Text|Document|Folder/);
    // For a screen reader the tile says the kind.
    expect(within(row).getAllByRole('img').length).toBeGreaterThan(0);
  }, 90_000);

  it('a file of today says the time too', async () => {
    phone();
    vi.setSystemTime(1_761_200_000_000);
    try {
      await renderPage(page, { state: 'placesFive', path: at(HOME) });
      expect(plain((await rowOf('notes.txt')).textContent)).toMatch(/\d:\d\d/);
    } finally { vi.useRealTimers(); }
  }, 90_000);

  it('has no eye behind the name; a press on the row still previews the file', async () => {
    phone();
    await renderPage(page, { state: 'placesFive', path: at(HOME) });
    const row = await rowOf('notes.txt');
    expect(row.querySelector('[class*=previewHint]')).toBeNull();
    await userEvent.click(within(row).getAllByText('notes.txt')[0]!);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  }, 90_000);
});

describe('the path', () => {
  it('has a sign after the computer’s name', async () => {
    await renderPage(page, { state: 'placesFive', path: at(MEDIA) });
    await rowOf('photo-001.jpg');
    const parts = within(screen.getByRole('region', { name: 'Left pane' })).getAllByRole('listitem');
    expect(parts.map((x) => plain(x.textContent)).slice(-2)).toEqual(['srv', 'media']);
    expect(parts[0]!.querySelector('svg')).not.toBeNull();
    // Nothing hides it: a rule that hides the first sign is only for a path whose first part is "/".
    const hides = readFileSync('hub/src/pages/files/files.module.css', 'utf8').match(/^.*li:first-child > svg \{/gm) ?? [];
    expect(hides.filter((x) => !x.startsWith('.crumbs:not([data-named-root])'))).toEqual([]);
    expect(parts[0]!.closest('[data-named-root]')).not.toBeNull();
  }, 90_000);

  it('the page before: "/" is its own sign', async () => {
    await renderPage(page, { state: 'placesFive', path: `/files?files=old&a=${HANDLE}&ap=${encodeURIComponent(MEDIA)}` });
    await rowOf('photo-001.jpg');
    const parts = within(screen.getByRole('region', { name: 'Left pane' })).getAllByRole('listitem');
    expect(plain(parts[0]!.textContent)).toBe('/');
    expect(parts[0]!.querySelector('svg')).toBeNull();
  }, 90_000);
});
