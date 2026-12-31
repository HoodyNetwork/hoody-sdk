// The three dots and the box of a computer's row in the left list: they ask for the menu of that row's computer, and a range covers
// the rows between.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { fireEvent } from '@testing-library/react';
import { quick } from '@kit/quick/ask';
import { MenuProvider, Row, type MenuContext } from '../AreasRow';
import { ShellDataProvider, type ShellData } from '../context';
import { MenuComputer } from './MenuComputer';
import { picked } from './picked';
import { HAS_MENU } from './RowActions';
import strings from './strings.en.json';

const NAMES = ['atlas', 'borealis', 'cedar', 'granite'];
const menu: MenuContext = { area: 'computers', follow: vi.fn(), go: vi.fn(), path: '/computers', search: {}, pins: { has: () => false, toggle: vi.fn(), full: false }, touch: false };
const list = (several: boolean) => render(
  <MenuProvider value={menu}><ul data-column="panel">
    {NAMES.map((name) => <Row key={name} id={`computer/${name}`} name={name} face={<i />} href={`/computers?sel=${name}`} computer={name} several={several} pin state="running" />)}
  </ul></MenuProvider>,
);
const box = (name: string) => screen.getByRole('checkbox', { name: strings['choose.named'].replace('{{name}}', name) });

// Without the computers' menu (HAS_MENU) a row has no dots and no box.
describe.runIf(HAS_MENU)('a computer in the left list', () => {
  afterEach(() => act(() => { quick.clear(); picked.clear(); }));

  it('its dots ask for the menu of that computer and open no page', async () => {
    list(false);
    await userEvent.click(screen.getByRole('button', { name: /cedar/ }));
    expect(quick.menu()).toMatchObject({ computer: 'cedar', name: 'cedar' });
    expect(quick.menu()?.own?.map((e) => e.id)).toEqual(['pin']);
    expect(menu.go).not.toHaveBeenCalled();
  });

  it('with few computers there is nothing to choose', () => {
    list(false);
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('with many, a press and a press with Shift choose the rows between', async () => {
    list(true);
    const user = userEvent.setup();
    await user.click(box('borealis'));
    await user.keyboard('{Shift>}');
    await user.click(box('granite'));
    await user.keyboard('{/Shift}');
    expect([...picked.all()].sort()).toEqual(['borealis', 'cedar', 'granite']);
    expect(menu.go).not.toHaveBeenCalled();
  });

  it('the menu itself chooses too, for the keyboard and a finger', async () => {
    list(true);
    await userEvent.click(screen.getByRole('button', { name: /cedar/ }));
    const choose = quick.menu()?.own?.find((e) => e.id === 'choose');
    act(() => choose?.onAction?.());
    expect([...picked.all()]).toEqual(['cedar']);
  });

  it('resting on its row opens the card with its places, once and without a menu of its own; "." does not open the menu there', async () => {
    const cedar = { id: 'c2', name: 'cedar', running: true, state: 'running', lifecycle: 'running', place: 'Helsinki' };
    render(<ShellDataProvider value={{ computers: [cedar], realms: [], realmId: 'all', computerId: undefined } as unknown as ShellData}>
      <MenuProvider value={menu}><ul data-column="panel"><Row id="computer/c2" name="cedar" face={<i />} href="/computers?sel=c2" computer="c2" flag="🇫🇮" place="Helsinki" state="running" /></ul></MenuProvider>
    </ShellDataProvider>);
    const row = screen.getByRole('link', { name: /cedar/ });
    expect(row).toHaveAccessibleDescription(expect.stringContaining('Helsinki'));
    // The menu's keys look for the row's parts beside its link.
    expect(row.parentElement!.querySelector(':scope > [data-more] button')).not.toBeNull();
    act(() => row.focus());
    await userEvent.keyboard('.');
    expect(quick.menu()).toBeNull();
    // The card opens from the holder of the words; the menu's own places need the pages, so the card's head is what shows here.
    // The test's page has no layout and no pointer: the card asks for both.
    const matches = Element.prototype.matches;
    const under = vi.spyOn(Element.prototype, 'matches').mockImplementation(function on(this: Element, q: string) { return q === ':hover' ? this.contains(row) : matches.call(this, q); });
    const box = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(100, 100, 60, 20));
    fireEvent.pointerEnter(row.closest('span')!, { pointerType: 'mouse', clientX: 10, clientY: 10 });
    fireEvent.pointerMove(row.closest('span')!, { pointerType: 'mouse', clientX: 10, clientY: 10 });
    await waitFor(() => expect(document.querySelectorAll('[data-hover-card]')).toHaveLength(1), { timeout: 2000 });
    expect(document.querySelector('[data-hover-card]')).toHaveTextContent('cedar');
    expect(within(document.querySelector<HTMLElement>('[data-hover-card]')!).queryAllByRole('button')).toHaveLength(0);
    under.mockRestore();
    box.mockRestore();
  });

  it('a computer that heads a group (Browsers, Notes) has the same dots, and they do not fold it', async () => {
    render(<ShellDataProvider value={{ computers: [], realms: [], realmId: 'all', computerId: undefined } as unknown as ShellData}>
      <MenuComputer page="test" computer={{ id: 'c2', name: 'cedar' }}><p>its browsers</p></MenuComputer>
    </ShellDataProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'Actions for cedar' }));
    expect(quick.menu()).toMatchObject({ computer: 'c2', name: 'cedar' });
    expect(screen.getByText('its browsers')).toBeInTheDocument();
  });

  it('a computer that heads a group has its card on its name, and the rows under it are not part of it', () => {
    render(<ShellDataProvider value={{ computers: [{ id: 'c2', name: 'cedar', state: 'running', lifecycle: 'running' }], realms: [], realmId: 'all', computerId: undefined } as unknown as ShellData}>
      <MenuComputer page="test" computer={{ id: 'c2', name: 'cedar' }}><p>its browsers</p></MenuComputer>
    </ShellDataProvider>);
    const head = screen.getByText('cedar').closest('[data-head]')!;
    const region = screen.getByRole('region', { name: 'cedar' });
    // The card's holder stands between the group and its head.
    expect(head.parentElement).not.toBe(region);
    expect(region.contains(head)).toBe(true);
    expect(head.parentElement!.contains(screen.getByText('its browsers'))).toBe(false);
  });
});
