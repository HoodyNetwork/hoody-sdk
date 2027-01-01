// With many computers the menu of Files draws in full only the rows in view; the others stand as their plain name, so the
// browser's own search, the keyboard and a screen reader have the whole list.
// drawn: a row turns from its plain name into the full row in the drawn menu alone, as it comes into view.
import { act, cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bootFixtureCore } from '@core';
import type { FilePlacesProps, MenuPlace } from '../pages/files/menu';
import { FilesArea } from './AreasFiles';
import { MenuProvider } from './AreasRow';
import { ShellDataProvider, type ShellComputer } from './context';
import { render } from './menu.testkit';

const idOf = (i: number) => 'c0a715000000000000000' + String(i).padStart(3, '0');
const COMPUTERS: ShellComputer[] = Array.from({ length: 40 }, (_, i) => ({ id: idOf(i), name: 'atlas-' + String(i).padStart(2, '0'), state: 'running' }));
/** The computer that Files shows; the first unless a test says otherwise. */
let shown = 0;

vi.mock('../pages/files/menu', () => ({
  FilePlaces: ({ other, draw }: FilePlacesProps) => {
    const on = COMPUTERS.find((c) => c.id === other) ?? COMPUTERS[shown]!;
    const mine: MenuPlace[] = [{ key: 'home', kind: 'home', name: 'Home folder', href: `/files?cid=${on.id}`, current: !other }];
    return draw(other ? mine : [...mine, ...COMPUTERS.filter((c) => c !== on).map((c): MenuPlace => ({ key: 'c:' + c.id, kind: 'computer', name: c.name, href: `/files?cid=${c.id}`, current: false }))], on.name, on.id);
  },
}));

/** What the browser tells: these rows came into view. */
let comes: (els: readonly Element[]) => void;
class Observer {
  seen = new Set<Element>();
  constructor(private say: (entries: { isIntersecting: boolean; target: Element }[]) => void) {
    comes = (els) => act(() => this.say(els.filter((el) => this.seen.has(el)).map((target) => ({ isIntersecting: true, target }))));
  }
  observe(el: Element) { this.seen.add(el); }
  unobserve(el: Element) { this.seen.delete(el); }
  disconnect() { this.seen.clear(); }
}

const menu = () => (
  <ShellDataProvider value={{ realms: [], realmId: 'all', computers: COMPUTERS, computersRead: undefined, botsWaiting: 0 }}>
    <MenuProvider value={{ area: 'files', follow: () => {}, go: () => {}, path: '/files', search: {}, pins: { has: () => false, toggle: () => {}, full: false }, touch: false }}>
      <FilesArea />
    </MenuProvider>
  </ShellDataProvider>
);
const show = () => render(menu());
const group = (i: number) => screen.getByRole('region', { name: COMPUTERS[i]!.name });
/** In full: it has its arrow. */
const full = (i: number) => within(group(i)).queryByRole('button', { name: 'Parts of ' + COMPUTERS[i]!.name }) !== null;

beforeEach(() => { shown = 0; localStorage.clear(); bootFixtureCore({ rules: [] }); vi.stubGlobal('IntersectionObserver', Observer); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('the first ones are drawn in full, those below as their name with their address', async () => {
  show();
  await screen.findByRole('region', { name: 'atlas-00' });
  expect(COMPUTERS.map((_, i) => full(i))).toEqual(COMPUTERS.map((_, i) => i < 24));
  const link = within(group(39)).getByRole('link', { name: 'atlas-39' });
  expect(link.getAttribute('href')).toContain('/files?cid=' + idOf(39));
});

it('a row that comes into view is drawn in full and stays so, the others stay as they are', async () => {
  show();
  await screen.findByRole('region', { name: 'atlas-00' });
  const before = group(30);
  comes([before]);
  expect(full(30)).toBe(true);
  expect(group(30)).toBe(before);
  expect(full(31)).toBe(false);
  comes([group(31)]);
  expect([full(30), full(31), full(32)]).toEqual([true, true, false]);
});

it('the keyboard stays on a row that is drawn in full while it stands there', async () => {
  show();
  await screen.findByRole('region', { name: 'atlas-00' });
  act(() => within(group(35)).getByRole('link').focus());
  comes([group(35), group(36)]);
  expect(full(35)).toBe(true);
  expect(within(group(35)).getByRole('link', { name: /atlas-35/ })).toHaveFocus();
});

it('the open computer and one whose places were opened are drawn in full wherever they stand', async () => {
  shown = 33;
  const first = show();
  await screen.findByRole('region', { name: 'atlas-00' });
  expect(full(33)).toBe(true);
  expect(within(group(33)).getByText('Home folder')).toBeInTheDocument();
  expect(full(37)).toBe(false);
  comes([group(37)]);
  await userEvent.click(within(group(37)).getByRole('button', { name: 'Parts of atlas-37' }));
  expect(within(group(37)).getByText('Home folder')).toBeInTheDocument();
  first.unmount();
  show();
  await screen.findByRole('region', { name: 'atlas-00' });
  expect(within(group(37)).getByText('Home folder')).toBeInTheDocument();
  expect([full(36), full(37)]).toEqual([false, true]);
});

it('a row drawn in full because it was the open one stays full when another computer is opened', async () => {
  shown = 33;
  const { rerender } = show();
  await screen.findByRole('region', { name: 'atlas-00' });
  expect([full(33), full(34)]).toEqual([true, false]);
  shown = 2;
  rerender(menu());
  expect(within(group(2)).getByText('Home folder')).toBeInTheDocument();
  expect([full(33), full(34)]).toEqual([true, false]);
});

it('a plain row is a head as the full ones are: the menu gives both the same height by that mark', async () => {
  show();
  await screen.findByRole('region', { name: 'atlas-00' });
  for (const i of [0, 39]) expect(group(i).querySelector('[data-head] > [data-row]')).not.toBeNull();
});

it('a browser that cannot tell what is in view draws all of them in full', async () => {
  vi.stubGlobal('IntersectionObserver', undefined);
  show();
  await screen.findByRole('region', { name: 'atlas-00' });
  expect(COMPUTERS.every((_, i) => full(i))).toBe(true);
});
