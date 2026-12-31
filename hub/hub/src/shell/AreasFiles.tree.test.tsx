// The menu of Files is a tree: the computers side by side, the places of each one level deeper, below their own computer only, and
// the line down the side ends at the last place.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bootFixtureCore, buyerFixtures, setupFixtures } from '@core';
import { quick } from '@kit/quick/ask';
import type { FilePlacesProps, MenuPlace } from '../pages/files/menu';
import { FilesArea } from './AreasFiles';
import { MenuProvider } from './AreasRow';
import own from './areasThings.strings.en.json';
import { ShellDataProvider, type ShellComputer } from './context';
import { render } from './menu.testkit';
import { HAS_MENU } from './rowActions/RowActions';

const COMPUTERS: ShellComputer[] = [
  { id: 'c0a7150000000000000000a1', name: 'atlas', state: 'running' },
  { id: 'c0a7150000000000000000b2', name: 'borealis', state: 'running' },
  { id: 'c0a7150000000000000000c3', name: 'cedar', state: 'stopped' },
];
const [ATLAS, BOREALIS] = COMPUTERS as [ShellComputer, ShellComputer, ShellComputer];

/** A folder's own menu was asked for. */
const asked = vi.fn();
// The page's own list needs a computer that answers; here it says what it would: atlas is open, its folder in use.
vi.mock('../pages/files/menu', () => ({
  FilePlaces: ({ other, draw }: FilePlacesProps) => {
    const on = COMPUTERS.find((c) => c.id === other) ?? ATLAS;
    const place = (key: string, kind: MenuPlace['kind'], name: string): MenuPlace => ({ key, kind, name, href: `/files?cid=${on.id}&at=${key}`, current: !other && key === 'home' });
    const mine: MenuPlace[] = [{ ...place('home', 'home', 'Home folder'), more: { open: false, onNear: () => {}, onPress: asked } }, place('top', 'top', 'Whole disk')];
    return draw(other ? mine : [...mine, ...COMPUTERS.filter((c) => c !== on).map((c): MenuPlace => ({ key: 'c:' + c.id, kind: 'computer', name: c.name, href: `/files?cid=${c.id}`, current: false }))], on.name, on.id);
  },
}));

const show = (computers = COMPUTERS, computersRead?: 'loading' | 'unknown') => render(
  <ShellDataProvider value={{ realms: [], realmId: 'all', computers, computersRead, botsWaiting: 0 }}>
    <MenuProvider value={{ area: 'files', follow: () => {}, go: () => {}, path: '/files', search: { cid: ATLAS.id }, pins: { has: () => false, toggle: () => {}, full: false }, touch: false }}>
      <FilesArea />
    </MenuProvider>
  </ShellDataProvider>,
);
const placesOf = (name: string) => within(screen.getByRole('region', { name })).queryAllByRole('listitem').map((li) => li.textContent);

beforeEach(() => { localStorage.clear(); bootFixtureCore({ rules: [] }); });
afterEach(cleanup);

it('two computers stand side by side, each with its own places one level deeper', async () => {
  show();
  const atlas = await screen.findByRole('region', { name: 'atlas' });
  const borealis = screen.getByRole('region', { name: 'borealis' });
  expect(borealis.parentElement).toBe(atlas.parentElement);
  expect(placesOf('atlas')).toEqual(['Home folder', 'Whole disk']);
  // The one that is not open starts folded; its arrow opens it and leaves the other as it is.
  expect(placesOf('borealis')).toEqual([]);
  await userEvent.click(within(borealis).getByRole('button', { name: 'Parts of borealis' }));
  expect(placesOf('borealis')).toEqual(['Home folder', 'Whole disk']);
  expect(placesOf('atlas')).toEqual(['Home folder', 'Whole disk']);
  for (const a of within(borealis).getAllByRole('link')) expect(a.getAttribute('href')).toContain(BOREALIS.id);
  // A computer that does not run has nothing to open: a row, no parent.
  expect(screen.queryByRole('region', { name: 'cedar' })).toBeNull();
  expect(screen.getByRole('link', { name: /cedar/ })).toBeInTheDocument();
});

it('with no server the menu says in one sentence what will stand there', async () => {
  bootFixtureCore({ rules: buyerFixtures('eligible') });
  show([]);
  expect(await screen.findByText(own['files.none'], {}, { timeout: 8000 })).toBeInTheDocument();
  expect(screen.queryByText('Home folder')).toBeNull();
});

it('with a server and no computer yet the same sentence stands there: no computer, no folder', async () => {
  bootFixtureCore({ rules: setupFixtures('owned', { full: true }) });
  show([]);
  expect(await screen.findByText(own['files.none'], {}, { timeout: 8000 })).toBeInTheDocument();
  expect(screen.queryByText('Home folder')).toBeNull();
});

it.each(['loading', 'unknown'] as const)('a list of computers that is not known (%s) is not called empty', (computersRead) => {
  show([], computersRead);
  expect(screen.queryByText(own['files.none'])).toBeNull();
});

it('two long names that begin alike show their ends too, and are read whole', async () => {
  const [east, west] = ['warm-rose-wombat-east', 'warm-rose-wombat-west'];
  show([{ ...ATLAS, name: east }, { ...BOREALIS, name: west }]);
  expect(within(await screen.findByRole('region', { name: east })).getByRole('link', { name: new RegExp(east) })).toBeInTheDocument();
  expect(await screen.findByText('warm-ro…at-east')).toHaveAttribute('aria-hidden', 'true');
  expect(screen.getByText('warm-ro…at-west')).toHaveAttribute('aria-hidden', 'true');
});

it('one mark: on the open place, and on its computer while that is folded', async () => {
  show();
  const atlas = await screen.findByRole('region', { name: 'atlas' });
  const marked = () => [...document.querySelectorAll('[aria-current="page"]')].map((x) => x.textContent);
  expect(marked()).toEqual(['Home folder']);
  await userEvent.click(within(atlas).getByRole('button', { name: 'Parts of atlas' }));
  expect(marked()).toHaveLength(1);
  expect(marked()[0]).toContain('atlas');
});

it('the line down the side ends at the last place', () => {
  const css = readFileSync(join(import.meta.dirname, 'AreasMenu.module.css'), 'utf8');
  // Every rule of the selector together: it can also end the list of a rule it shares with others.
  const rule = (selector: string) => css.split(`\n${selector} {`).slice(1).map((x) => x.split('}')[0]).join('\n');
  // The list's own line, which would run on to its end, is off; each place draws its piece, the last one only half its row.
  expect(rule('.menu .tree > section > ul::before')).toContain('content: none');
  expect(rule('.tree > section > ul > li::after')).toContain('inset-block: 0');
  expect(rule('.tree > section > ul > li:last-child::after')).toMatch(/inset-block-end: auto;\s*block-size: calc\(var\(--row-h\) \/ 2 \+ 1px\)/);
});

it.runIf(HAS_MENU)('every computer has its three dots, one that is off too, and they ask for the menu of that computer', async () => {
  show();
  await screen.findByRole('region', { name: 'atlas' });
  for (const c of COMPUTERS) {
    await userEvent.click(screen.getByRole('button', { name: `Actions for ${c.name}` }));
    expect(quick.menu()).toMatchObject({ computer: c.id, name: c.name });
    act(() => quick.clear());
  }
});

it('a place with a menu has its dots; they, a right click and "." ask for it, a place without a menu has none of that', async () => {
  asked.mockClear();
  show();
  const atlas = await screen.findByRole('region', { name: 'atlas' });
  await userEvent.click(within(atlas).getByRole('button', { name: 'Actions for Home folder' }));
  expect(asked).toHaveBeenCalledTimes(1);
  const home = within(atlas).getByRole('link', { name: /Home folder/ });
  expect(fireEvent.contextMenu(home)).toBe(false);
  fireEvent.keyDown(home, { key: '.' });
  expect(asked).toHaveBeenCalledTimes(3);
  expect(within(atlas).queryByRole('button', { name: 'Actions for Whole disk' })).toBeNull();
  fireEvent.contextMenu(within(atlas).getByRole('link', { name: /Whole disk/ }));
  expect(asked).toHaveBeenCalledTimes(3);
});

it('the card of a computer comes from its name, for one that runs as for one that is off', async () => {
  show();
  await screen.findByRole('region', { name: 'atlas' });
  // The test's page has no layout and no pointer: the card asks for both.
  const matches = Element.prototype.matches;
  const box = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(100, 100, 60, 20));
  for (const name of ['borealis', 'cedar']) {
    const link = screen.getByRole('link', { name: new RegExp(name) });
    const under = vi.spyOn(Element.prototype, 'matches').mockImplementation(function on(this: Element, q: string) { return q === ':hover' ? this.contains(link) : matches.call(this, q); });
    for (let el: Element | null = link; el; el = el.parentElement) { fireEvent.pointerEnter(el, { pointerType: 'mouse', clientX: 10, clientY: 10 }); fireEvent.pointerMove(el, { pointerType: 'mouse', clientX: 10, clientY: 10 }); }
    await waitFor(() => expect(document.querySelector('[data-hover-card]')).toHaveTextContent(name), { timeout: 2000 });
    under.mockRestore();
  }
  box.mockRestore();
});
