// A computer's name: its card with its places, and its menu. Whatever is pressed is about the computer named, also while the
// Hub works with another one.
// drawn: every case needs a made-up clock and pointer, which would change the cases of another file
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computerHandle, computerHref, computerSel } from '@core';
import { ShellDataProvider, type ShellComputer } from '../../shell/context';
import { PagesProvider } from '../../shell/pageLinks';
import { ComputerLink } from '../controls/ComputerLink';
import { ComputerNames } from '../controls/ComputerNames';
import { quick } from '../quick/ask';
import { ComputerDots } from './computerThing';
import { ThingLink } from './ThingLink';

const atlas: ShellComputer = { id: 'a1b2c3d4e5f60718293a4b5c', name: 'atlas', state: 'running', server: { name: 'Swift Otter' } };
const borealis: ShellComputer = { id: 'b1b2c3d4e5f60718293a4b5d', name: 'borealis', state: 'running', flag: '🇩🇪', server: { name: 'Bright Lynx', saved: true, host: 'crisp-wren-dee', city: 'Frankfurt' } };
const cedar: ShellComputer = { id: 'c1b2c3d4e5f60718293a4b5e', name: 'cedar', state: 'stopped' };
const PAGES = ['computers', 'board', 'files'].map((id) => ({ id, path: `/${id}` }));

// The Hub works with atlas; every case presses on another computer.
const show = (ui: ReactNode, pages = PAGES) => render(
  <PagesProvider pages={pages as never}>
    <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [atlas, borealis, cedar], computerId: atlas.id }}>{ui}</ShellDataProvider>
  </PagesProvider>,
);
const card = () => document.querySelector<HTMLElement>('[data-hover-card]');
const name = (n: string) => screen.getByRole('link', { name: n });
let under: Element | null = null;
const matches = Element.prototype.matches;
const rest = (el: Element, pointerType = 'mouse') => {
  under = el;
  const words = el.closest('span')!;
  fireEvent.pointerEnter(words, { pointerType, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(words, { pointerType, clientX: 10, clientY: 10 });
  act(() => { vi.advanceTimersByTime(600); });
};

beforeEach(() => {
  quick.hosted();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  under = null;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function on(this: Element, q: string) {
    return q === ':hover' ? under !== null && this.contains(under) : matches.call(this, q);
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(100, 100, 60, 20));
});
afterEach(() => {
  act(() => { vi.runOnlyPendingTimers(); quick.clear(); });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a computer by its name', () => {
  it('the card says how it is and leads to four places of that computer', () => {
    show(<ComputerLink name="borealis" id={borealis.id} />);
    rest(name('borealis'));
    expect(card()).toHaveTextContent('Running');
    expect(card()).toHaveTextContent('Frankfurt');
    expect(card()).toHaveTextContent('Bright Lynx');
    // The exact name of the server says nothing here: it is under the pointer, where a person gave the server another.
    expect(card()).not.toHaveTextContent('crisp-wren-dee');
    expect(screen.getByText('Bright Lynx')).toHaveAttribute('title', 'crisp-wren-dee');
    const ways = [...card()!.querySelectorAll('a')].map((a) => [a.textContent, decodeURIComponent(a.getAttribute('href') ?? '')]);
    const at = `/computers?sel=${computerSel(borealis)}`;
    expect(ways).toEqual([
      ['Terminal', `/board/open/${computerHandle(borealis)}/terminal-1`],
      ['Desktop', `${at}&tab=desktop`],
      ['Files', `/files?a=${computerHandle(borealis)}&ap=~/&acid=${borealis.id}`],
      ['Settings', `${at}&tab=settings`],
    ]);
  });

  it('the card says which Bots are on it and how many of its chats wait, of that computer alone', () => {
    const bot = (key: string, computer: string) => ({ key, name: key, computer, realm: 'r', role: '', waiting: false, running: false, ask: '', why: '' as const, tasks: 0, at: null });
    const chat = (id: string) => ({ id, computer: 'x', realm: 'r', sid: id, title: 't' });
    render(
      <PagesProvider pages={PAGES as never}>
        <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [atlas, borealis], computerId: atlas.id, menuBots: [bot('Chief', borealis.id), bot('Ledger', borealis.id), bot('Scout', borealis.id), bot('Iris', atlas.id)], waitingChats: [chat(borealis.id), chat(atlas.id)] }}>
          <ComputerLink name="borealis" id={borealis.id} />
        </ShellDataProvider>
      </PagesProvider>,
    );
    rest(name('borealis'));
    expect(card()).toHaveTextContent('Chief, Ledger +1');
    expect(card()).toHaveTextContent('1 needs you');
    expect(card()).not.toHaveTextContent('Iris');
  });

  it('one that is off offers to start that one, and no place that would be empty', () => {
    show(<ComputerLink name="cedar" id={cedar.id} />);
    rest(name('cedar'));
    expect([...card()!.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Settings']);
    const start = [...card()!.querySelectorAll('button')].find((b) => b.textContent === 'Start')!;
    fireEvent.click(start);
    expect(quick.todo().map((x) => [x.act, x.ids])).toEqual([['start', [cedar.id]]]);
    expect(card()).toBeNull();
  });

  it.each([
    ['a right click beside the name', () => fireEvent.contextMenu(screen.getByRole('button', { name: 'Actions for borealis' }))],
    ['"."', () => fireEvent.keyDown(name('borealis'), { key: '.' })],
    ['its dots', () => fireEvent.click(screen.getByRole('button', { name: 'Actions for borealis' }))],
  ])('%s opens the menu of that computer', (_, press) => {
    show(<ComputerLink name="borealis" id={borealis.id} variant="nav" />);
    act(press);
    expect(quick.menu()).toMatchObject({ computer: borealis.id, name: 'borealis' });
  });

  it('the dots of the card open the menu too, and the card goes', () => {
    show(<ComputerLink name="borealis" id={borealis.id} />);
    expect(screen.queryByRole('button', { name: 'Actions for borealis' })).toBeNull();
    rest(name('borealis'));
    fireEvent.click(card()!.querySelector('button')!);
    expect(quick.menu()?.computer).toBe(borealis.id);
    expect(card()).toBeNull();
  });

  it('a finger gets no card; the dots stand beside the name', () => {
    show(<ComputerLink name="borealis" id={borealis.id} variant="nav" />);
    rest(name('borealis'), 'touch');
    expect(card()).toBeNull();
    expect(screen.getByRole('button', { name: 'Actions for borealis' })).toHaveAttribute('aria-haspopup', 'menu');
  });

  it('a page this load does not serve has no place in the card', () => {
    show(<ComputerLink name="borealis" id={borealis.id} />, PAGES.slice(0, 1));
    rest(name('borealis'));
    expect([...card()!.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Desktop', 'Settings']);
  });

  it('one the list does not hold is a link alone', () => {
    show(<ComputerLink name="birch" id="d1b2c3d4e5f60718293a4b5f" variant="nav" />);
    rest(name('birch'));
    expect(card()).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    fireEvent.contextMenu(name('birch'));
    expect(quick.menu()).toBeNull();
  });

  it('a ThingLink to a computer has the same card, whatever the page gives it', () => {
    show(<ThingLink kind="computer" name="cedar" href={`${computerHref(computerSel(cedar))}&tab=settings`} actions={[{ label: 'Its log', href: '/logs' }]} />);
    rest(name('cedar'));
    expect([...card()!.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Settings']);
    act(() => { fireEvent.keyDown(name('cedar'), { key: '.' }); });
    expect(quick.menu()?.computer).toBe(cedar.id);
  });

  it('a right click on the link keeps the browser\'s own menu', () => {
    show(<ComputerLink name="borealis" id={borealis.id} variant="nav" />);
    expect(fireEvent.contextMenu(name('borealis'))).toBe(true);
    rest(name('borealis'));
    expect(fireEvent.contextMenu(card()!.querySelector('a')!), 'a place in the card').toBe(true);
    expect(quick.menu()).toBeNull();
  });

  it('no Tab stop in the card, and a press on a place takes it away', () => {
    show(<ComputerLink name="borealis" id={borealis.id} />);
    rest(name('borealis'));
    const inside = [...card()!.querySelectorAll<HTMLElement>('a, button')];
    expect(inside.map((x) => x.tabIndex)).toEqual(inside.map(() => -1));
    fireEvent.click(card()!.querySelector('a')!);
    expect(card()).toBeNull();
  });

  it('"." pressed before the card has come: only the menu comes', () => {
    show(<ComputerLink name="borealis" id={borealis.id} variant="nav" />);
    const words = name('borealis').closest('span')!;
    under = words;
    fireEvent.pointerEnter(words, { pointerType: 'mouse', clientX: 10, clientY: 10 });
    fireEvent.pointerMove(words, { pointerType: 'mouse', clientX: 10, clientY: 10 });
    act(() => { vi.advanceTimersByTime(200); });
    act(() => { fireEvent.keyDown(name('borealis'), { key: '.' }); });
    act(() => { vi.advanceTimersByTime(1000); });
    expect(card()).toBeNull();
    expect(quick.menu()?.computer).toBe(borealis.id);
  });

  it('one that is being deleted has no card and no dots, whatever the page still knows of it', () => {
    const gone: ShellComputer = { ...cedar, lifecycle: 'gone' };
    const at = `${computerHref(computerSel(cedar))}&tab=settings`;
    render(
      <PagesProvider pages={PAGES as never}>
        <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [gone] }}>
          <ThingLink kind="computer" name="cedar" href={at} state={{ tone: 'on', label: 'Running' }} actions={[{ label: 'Its log', href: '/logs' }]} />
          <ComputerDots id={cedar.id} />
        </ShellDataProvider>
      </PagesProvider>,
    );
    rest(name('cedar'));
    expect(card()).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a link made before a rename is still about that computer', () => {
    show(<ThingLink kind="computer" name="old-name" href={computerHref(computerSel({ ...borealis, name: 'old-name' }))} />);
    rest(name('old-name'));
    expect(card()).toHaveTextContent('Bright Lynx');
  });

  it('"." takes the card away that stands under the pointer', () => {
    show(<ComputerLink name="borealis" id={borealis.id} variant="nav" />);
    rest(name('borealis'));
    expect(card()).not.toBeNull();
    act(() => { fireEvent.keyDown(name('borealis'), { key: '.' }); });
    expect(card()).toBeNull();
    expect(quick.menu()?.computer).toBe(borealis.id);
  });

  it('several in one sentence, each a link to its own', () => {
    show(<p><ComputerNames computers={[borealis, cedar, { ...atlas, name: 'cedar' }]} /></p>);
    const seen = document.querySelector('p')!.cloneNode(true) as HTMLElement;
    seen.querySelectorAll('[hidden]').forEach((x) => x.remove());
    expect(seen).toHaveTextContent('borealis, cedar, and cedar');
    expect(screen.getAllByRole('link').map((a) => decodeURIComponent(a.getAttribute('href') ?? ''))).toEqual([borealis, cedar, { ...atlas, name: 'cedar' }].map((c) => `/computers?sel=${computerSel(c)}`));
  });

  it('the dots alone, for a place that does not name its computer', () => {
    show(<ComputerDots id={cedar.id} />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for cedar' }));
    expect(quick.menu()?.computer).toBe(cedar.id);
  });
});
