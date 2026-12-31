// Hoody on X and the Hoody SDK on GitHub. In a design's own bar: two quiet marks while it has room for them, else two rows
// with words in the account menu; at every width they are at exactly one of the two places, and they never take width
// from the search field. In the Hub's own bar: the GitHub mark, and X as a row of the account menu; on a phone both are rows.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from './context';
import { render } from './menu.testkit';
import { PagesProvider } from './pageLinks';
import { HOODY_DOCS, HOODY_NEWS } from './publicLinks';
import { Sidebar } from './Sidebar';
import strings from './strings.en.json';
import { TopBar } from './TopBar';
import s from './TopBar.module.css';

vi.mock('../ask', () => ({
  useAskWaiting: () => false,
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

let vw = 1440;
vi.stubGlobal('matchMedia', (q: string) => {
  const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
  return {
    get matches() {
      return m ? (m[1] === '<' ? vw < Number(m[2]) : vw >= Number(m[2])) : false;
    },
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  };
});

// The bar's layout, as far as the pair asks for it: `free` px are left once every other control and the whole search
// field (260 px) stand; the pair takes 72 (two 32 px marks and the 8 px gap), out of the empty middle first and then
// out of the field, as the bar's flex row does.
let free: number | null = null;
const observers = new Set<() => void>();
vi.stubGlobal('ResizeObserver', class {
  private readonly run: () => void;
  constructor(cb: (entries: unknown[]) => void) {
    this.run = () => cb([]);
  }
  observe() {
    observers.add(this.run);
  }
  unobserve() {}
  disconnect() {
    observers.delete(this.run);
  }
});
const real = Element.prototype.getBoundingClientRect;
vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
  const field = this.classList.contains(s.search!);
  if (free === null || !(field || this.classList.contains(s.spacer!))) return real.call(this);
  const left = free - (document.querySelector(`.${s.social}`) ? 72 : 0);
  return new DOMRect(0, 0, field ? 260 + Math.min(0, left) : Math.max(0, left), field ? 32 : 0);
});

const pg = (id: string, group: string) => ({ id, path: `/${id}`, title: id, strings: { [id]: id }, status: 'ready', load: async () => ({ default: () => null }), nav: { group, order: 0, icon: 'apps', label: id } }) as unknown as PageManifest;
const PAGES = [pg('home', 'main'), pg('account', 'account')];
/** Every part a design can name: its own bar, with nothing left out. */
const DESIGN = ['context', 'palette', 'actions', 'brand'];
/** A design's own bar at `width`. */
async function show(width: number, room: number | null = null) {
  return draw(width, room, <TopBar zones={DESIGN} onOpenPalette={() => {}} onOpenShortcuts={() => {}} />, '/home');
}
/** The Hub's own bar, with the left menu, where its account button stands from 768 px. */
async function showHubBar(width: number) {
  return draw(width, null, <>
    <TopBar onOpenPalette={() => {}} onOpenShortcuts={() => {}} />
    {width >= 768 && <Sidebar pages={PAGES} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />}
  </>, '/account');
}
async function draw(width: number, room: number | null, ui: ReactNode, at: string) {
  vw = width;
  free = room;
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <PagesProvider pages={PAGES}>{ui}</PagesProvider> }),
    history: createMemoryHistory({ initialEntries: [at] }),
  });
  await act(async () => {
    render(
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], account: { name: 'Ada' } }}>
        <RouterProvider router={router} />
      </ShellDataProvider>,
    );
    await router.load();
  });
}
/** The bar gets `room` px of free width. */
const resize = async (room: number) => act(async () => {
  free = room;
  for (const run of [...observers]) run();
});

const WANT = [
  [strings['social.x'], 'https://x.com/Hoody_AI'],
  [strings['social.github'], 'https://github.com/HoodyNetwork/hoody-sdk'],
];
const inBar = () => screen.queryAllByRole('link').filter((a) => a.getAttribute('target') === '_blank').map((a) => [a.getAttribute('aria-label'), a.getAttribute('href')]);
/** Opens the account menu, reads its rows for these two (each by the name that is read out) and closes it. Docs and What's new are outside
 *  rows of the menu at every width. What is in the Hub's own menu loads as it is first opened (account/PersonMenu.tsx). */
async function inMenu(button = strings['top.account']) {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: button })); });
  await screen.findByRole('menuitem', { name: strings['account.signOut'] }, { timeout: 20_000 });
  const out = screen.getAllByRole('menuitem').filter((a) => a.getAttribute('target') === '_blank');
  for (const a of out) expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  expect(out.map((a) => a.getAttribute('href'))).toEqual(expect.arrayContaining([HOODY_DOCS, HOODY_NEWS]));
  const found = out.filter((a) => a.getAttribute('data-key')?.startsWith('social-')).map((a) => [a.getAttribute('aria-label') ?? a.textContent, a.getAttribute('href')]);
  await act(async () => { fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' }); });
  return found;
}

afterEach(() => {
  cleanup();
  observers.clear();
  vw = 1440;
  free = null;
});

describe("Hoody on X and GitHub in the Hub's own bar", () => {
  it.each([1440, 1023, 768])('at %i px GitHub is a named link to a new tab in the bar, and X is a row of the account menu', async (width) => {
    await showHubBar(width);
    expect(inBar()).toEqual([WANT[1]]);
    const link = screen.getByRole('link', { name: strings['social.github'] });
    expect(link.closest('header')).not.toBeNull();
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
    // Each at one place: the menu does not say GitHub a second time.
    expect(await inMenu(`Ada, ${strings['top.account']}`)).toEqual([WANT[0]]);
  });

  it('on a phone the bar has no outside link, and both are rows of its account menu', async () => {
    await showHubBar(390);
    expect(inBar()).toEqual([]);
    expect(await inMenu()).toEqual(WANT);
  });
});

describe("Hoody on X and GitHub in a design's bar", () => {
  it('stand in the bar as two named links to a new tab, between Skills / SDK and the account menu, and not in the menu', async () => {
    await show(1440, 400);
    expect(inBar()).toEqual(WANT);
    for (const [name] of WANT) {
      const link = screen.getByRole('link', { name });
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
      expect(link.compareDocumentPosition(screen.getByRole('button', { name: strings['top.account'] })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(await inMenu()).toEqual([]);
  });

  it.each([1023, 768, 390])('at %i px, however much room is measured, they are two rows of the account menu and not in the bar', async (width) => {
    await show(width, 400);
    expect(inBar()).toEqual([]);
    expect(await inMenu()).toEqual(WANT);
  });

  it('leave the bar before the search field gives up width, come back once it has room, and hold still in between', async () => {
    await show(1440, 72);
    expect(inBar()).toEqual(WANT);
    await resize(70);
    expect(inBar()).toEqual([]);
    expect(await inMenu()).toEqual(WANT);
    // The same width measured again without them: still too tight, so they do not come and go.
    await resize(70);
    expect(inBar()).toEqual([]);
    await resize(-40);
    expect(inBar()).toEqual([]);
    await resize(72);
    expect(inBar()).toEqual(WANT);
    expect(await inMenu()).toEqual([]);
    await resize(72);
    expect(inBar()).toEqual(WANT);
  });

  it('a bar that is tight from the start never draws them', async () => {
    await show(1280, 10);
    expect(inBar()).toEqual([]);
    expect(await inMenu()).toEqual(WANT);
  });

  it('are quieter than their neighbours: muted, full ink under the pointer and the focus, no frame and no plate, the bar\'s hit area', () => {
    const css = fs.readFileSync(path.join(__dirname, 'TopBar.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1]!.includes('.social'));
    const rest = rules.find((m) => m[1]!.trim() === '.socialLink')?.[2] ?? '';
    expect(rest).toMatch(/color:\s*var\(--hx-muted\)/);
    expect(rest).toMatch(/block-size:\s*var\(--ctl-h\)/);
    expect(rest).toMatch(/inline-size:\s*var\(--ctl-h\)/);
    expect(rules.find((m) => /data-hovered/.test(m[1]!) && /data-focus-visible/.test(m[1]!))?.[2]).toMatch(/color:\s*var\(--hx-ink\)/);
    for (const m of rules) expect(m[2], m[1]!.trim()).not.toMatch(/(^|[;\s])(background|border(?!-radius)|outline:(?!\s*none))/);
    // The field's preferred width, which the pair must leave alone, is the number SocialLinks.tsx measures with.
    const source = fs.readFileSync(path.join(__dirname, 'SocialLinks.tsx'), 'utf8');
    expect(/SEARCH_WIDTH = (\d+);/.exec(source)?.[1]).toBe(/\.search \{[^}]*flex-basis:\s*(\d+)px/.exec(css)?.[1]);
  });
});
