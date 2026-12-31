// The left menu is built once: another page of the same section, a tab of it, or a look at the first page and back leave every row of it standing
// (the same nodes, not the same words), and its list at the place where it was.
// drawn: whether a row is the same element after a change of page is only known in the drawn menu, with the router around it
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore } from '@core';
import { switchTo } from '@core/realm';
import { FIXTURE_REALM } from '@core/transport';
import { definePage, type PageManifest } from '@kit/page';
import '@app/fixtures'; // the menu reads the computers' Bots and chats
import { buildRouter } from '../app/router';
import { AREAS, standsAlone } from './areas';

function wide() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1811 });
  vi.stubGlobal('matchMedia', (q: string) => {
    const at = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q), min = /\(min-width:\s*(\d+)px\)/.exec(q), max = /\(max-width:\s*(\d+)px\)/.exec(q);
    const matches = at ? (at[1] === '<' ? 1811 < Number(at[2]) : 1811 >= Number(at[2])) : min ? 1811 >= Number(min[1]) : max ? 1811 <= Number(max[1]) : false;
    return { matches, media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false };
  });
}
const page = (id: string): PageManifest =>
  definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: () => <h1 data-hub-title tabIndex={-1}>{'Page ' + id}</h1> }), status: 'ready', sensitive: false, strings: { title: id }, nav: { group: 'main', order: 0, icon: 'apps', label: 'title' } } as never);

/** The sections with a list, each with the pages of its own (not /ai: it leads on to the last chat, a page these tests do not have). */
const SECTIONS = AREAS.filter((x) => !standsAlone(x.id)).map((x) => ({ id: x.id, pages: [...new Set([...(x.own ?? []), ...x.groups.flatMap((g) => g.ids)])].filter((id) => /^[a-z]+$/.test(id) && id !== 'board' && id !== 'ai') }));
const PAGES = [...new Set(['home', 'ai', 'board', 'notifications', ...SECTIONS.flatMap((x) => x.pages)])].map(page);

async function hub(at: string) {
  const router = buildRouter(PAGES, { queryClient: new QueryClient(), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => {
    render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  await waitFor(() => expect(document.querySelector('#hub-main h1')).toBeTruthy(), { timeout: 5000 });
  return async (to: string) => {
    await act(async () => { await router.navigate({ to } as never); });
    await waitFor(() => expect(document.querySelector('#hub-main [data-hub-page]:not([data-hub-page-hidden]) h1')?.textContent).toBe('Page ' + to.slice(1).split(/[/?]/)[0]), { timeout: 5000 });
  };
}
const panel = () => document.querySelector<HTMLElement>('[data-column="panel"]');
const list = () => document.querySelector<HTMLElement>('[data-column="panel"] [data-menu-list]')!;
/** What a person sees as rows, without the ones in a list out of sight. */
const rows = () => [...panel()!.querySelectorAll<HTMLElement>('[data-row]')].filter((x) => { for (let e: HTMLElement | null = x; e; e = e.parentElement) if (e.style.display === 'none') return false; return true; });
const words = (all: readonly HTMLElement[]) => all.map((x) => x.textContent);
/** The rows as they are once nothing more arrives. */
async function settled() {
  let was = '';
  await waitFor(() => { const now = words(rows()).join('|'), same = now === was; was = now; expect(same && now !== '').toBe(true); }, { timeout: 5000, interval: 120 });
  return rows();
}

beforeEach(() => { localStorage.clear(); bootFixtureCore({ realm: 'all' }); wide(); Element.prototype.scrollIntoView = () => undefined; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('the left menu stands while its page changes', () => {
  it.each(SECTIONS.filter((x) => x.pages.length > 1).map((x) => [x.id, x.pages] as const))('%s', async (id, pages) => {
    const go = await hub('/' + pages[0]);
    await waitFor(() => expect(panel()).toBeTruthy());
    const box = panel(), before = await settled();
    for (const to of pages.slice(1)) {
      // The bare address of the Bots is the overview (kit/firstPage.ts isBareBots); its list has one of its own.
      await go(to === 'bots' ? '/bots?view=all' : '/' + to);
      expect(panel(), `${id}: ${to} built the panel anew`).toBe(box);
      // The open page's own row may change its form (it unfolds its places); every other row is the very same.
      const gone = before.filter((x) => !x.isConnected);
      expect(words(gone).length, `${id}: ${to} built anew: ${words(gone).join(', ')}`).toBeLessThanOrEqual(1);
    }
  });

  it.each(['/home', '/board', '/notifications', '/files'])('%s and back: the list that was left, as it was', async (other) => {
    const go = await hub('/computers');
    await waitFor(() => expect(panel()).toBeTruthy());
    const box = panel(), before = await settled();
    list().scrollTop = 120;
    fireEvent.scroll(list());
    await go(other);
    // Beside the Board and Notifications there is no list; beside the first page (in a window this wide) and Files their own.
    if (other === '/files' || other === '/home') { expect(panel()).not.toBe(box); expect(document.querySelectorAll('[data-column="panel"]')).toHaveLength(1); } else expect(panel()).toBeNull();
    await go('/computers');
    expect(panel()).toBe(box);
    expect(before.every((x) => x.isConnected)).toBe(true);
    expect(list().scrollTop).toBe(120);
  });

  it('Notes: the place for its list says that it is out of sight while the menu is folded', async () => {
    await hub('/notes');
    const place = () => document.querySelector('[data-menu-below="notes"]');
    await waitFor(() => expect(place()).toBeTruthy());
    expect(place()!.closest('[data-kept]')).toBeNull();
    const fold = () => act(async () => { fireEvent.click(document.querySelector('nav[data-areas] button[aria-keyshortcuts="["]')!); });
    await fold();
    expect(panel()).toBeNull();
    expect(place()!.closest('[data-kept]')).toBeTruthy();
    await fold();
    expect(place()!.closest('[data-kept]')).toBeNull();
  });

  it('a press on another area marks its sign at once and draws no list with it: the list comes with the address', async () => {
    await hub('/computers');
    await waitFor(() => expect(panel()).toBeTruthy());
    const box = panel(), before = await settled();
    const sign = (id: string) => document.querySelector<HTMLElement>(`nav[data-areas] [data-column="strip"] a[data-area="${id}"]`)!;
    const looks = (box: HTMLElement) => [...box.querySelectorAll('[data-row]')].map((x) => `${x.textContent} ${x.getAttribute('aria-current')} ${x.className}`).join('|');
    const was = looks(box!);
    expect(box!.querySelector('[data-row][aria-current="page"]')).toBeTruthy();
    fireEvent.click(sign('files'));
    expect(sign('files')).toHaveAttribute('aria-current', 'true');
    expect(sign('computers')).not.toHaveAttribute('aria-current');
    expect(panel()).toBe(box);
    expect(before.every((x) => x.isConnected)).toBe(true);
    // The list that is about to go has not moved: its open row is still the open one, with everything under it.
    expect(looks(box!)).toBe(was);
    expect(document.querySelectorAll('nav[data-areas] [data-menu-list]')).toHaveLength(1);
    // Right straight after Enter: the focus does not go into the list that is about to go, and is not lost with it.
    let lost = false;
    const watch = () => { lost ||= box!.contains(document.activeElement) || document.activeElement === document.body; };
    document.addEventListener('focusin', watch);
    sign('files').focus();
    fireEvent.keyDown(sign('files'), { key: 'ArrowRight' });
    await waitFor(() => expect(panel()).not.toBe(box), { timeout: 5000 });
    document.removeEventListener('focusin', watch);
    watch();
    expect(lost).toBe(false);
    await waitFor(() => expect(document.querySelector('#hub-main [data-hub-page]:not([data-hub-page-hidden]) h1')?.textContent).toBe('Page files'), { timeout: 5000 });
    expect(sign('files')).toHaveAttribute('aria-current', 'true');
  });

  it('another realm keeps no list of the one that was left', async () => {
    const go = await hub('/computers');
    await waitFor(() => expect(panel()).toBeTruthy());
    await go('/files');
    const lists = () => document.querySelectorAll('nav[data-areas] [data-menu-list]').length;
    expect(lists()).toBe(2);
    await act(async () => { expect(await switchTo(FIXTURE_REALM)).toBe(true); });
    await waitFor(() => expect(lists()).toBe(1));
    expect(panel()).toBeTruthy();
  });

  it('Files: another computer is opened, and the computers stand', async () => {
    await hub('/files');
    // A computer is a group with a head of its own; the open one shows its places.
    const heads = () => [...panel()!.querySelectorAll<HTMLElement>('section[data-headed] [data-head] a[data-row]')];
    await waitFor(() => expect(heads().length).toBeGreaterThan(1), { timeout: 5000 });
    await settled();
    const before = heads(), places = () => panel()!.querySelectorAll('section[data-headed] li').length;
    const other = before.find((x) => !x.closest('section')!.querySelector('li'))!;
    expect(places()).toBeGreaterThan(0);
    await act(async () => { fireEvent.click(other); });
    await waitFor(() => expect(other.closest('section')!.querySelector('li')).toBeTruthy(), { timeout: 5000 });
    expect(heads()).toEqual(before);
    expect(before.every((x) => x.isConnected)).toBe(true);
  });

  it('All, Bots and Agents: back on one of them its rows are the same, at the place where they were', async () => {
    await hub('/bots');
    await waitFor(() => expect(panel()?.querySelectorAll('button[aria-pressed]').length).toBe(3), { timeout: 5000 });
    const before = await settled();
    const kind = (i: number) => act(async () => { fireEvent.click(panel()!.querySelectorAll('button[aria-pressed]')[i]!); });
    list().scrollTop = 90;
    fireEvent.scroll(list());
    await kind(1);
    expect(list().scrollTop, 'Bots begins at its top').toBe(0);
    expect(words(rows())).not.toEqual(words(before));
    await kind(2);
    await kind(0);
    expect(rows()).toEqual(before);
    expect(list().scrollTop).toBe(90);
  });
});
