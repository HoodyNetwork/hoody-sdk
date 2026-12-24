// A computer leads with its letter, its own colour on the letter's corner; its state in words ends the trigger and every row.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { RouterProvider } from 'react-aria-components';
import { describe, expect, it, vi } from 'vitest';
import type * as CoreMod from '@core';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider, type ShellComputer, type ShellData } from './context';
import { PagesProvider } from './pageLinks';
import { ComputerSwitcher, PhoneContext } from './Switchers';

// The real core (ComputerMark normalises through computerColor); only the account capability is fixed.
vi.mock('@core', async (orig) => ({ ...(await orig<typeof CoreMod>()), useCan: () => true }));

const pg = (id: string) => ({ id, path: `/${id}`, title: id, strings: {}, status: 'ready' }) as unknown as PageManifest;
const R1 = '6a00000000000000000000c1';
const WEB: ShellComputer = { id: 'c1', name: 'web-prod-1', running: true, flag: '🇸🇬', color: '#E5484D' };
const DB: ShellComputer = { id: 'c2', name: 'db-1', running: false, flag: '🇩🇪', color: '#3E63DD' };
const PLAIN: ShellComputer = { id: 'c3', name: 'plain', running: true };

function mount(node: ReactNode, data: Partial<ShellData> = {}) {
  render(
    <RouterProvider navigate={vi.fn()}>
      <PagesProvider pages={[pg('computers')]}>
        <ShellDataProvider value={{ realms: [{ id: R1, name: 'Personal' }], realmId: R1, computers: [WEB, DB, PLAIN], computerId: 'c1', clearComputer: vi.fn(), setComputer: vi.fn(), ...data } as ShellData}>
          {node}
        </ShellDataProvider>
      </PagesProvider>
    </RouterProvider>,
  );
}
const press = async (el: Element) => act(async () => { fireEvent.click(el); });
const marks = (el: Element) => Array.from(el.querySelectorAll('[data-computer-color]'));
const colorOf = (el: Element) => marks(el).map((m) => m.getAttribute('data-computer-color'));
const trigger = () => screen.getByRole('button', { name: / Computer$/ });
const chip = () => screen.getByRole('button', { name: / Realm and computer$/ });
// What a row or trigger draws, in order, from its own children: the letter (with its colour), the flag, the name, the state.
const NAMES = [WEB, DB, PLAIN].map((c) => c.name);
const orderOf = (el: Element) =>
  Array.from(el.children).flatMap((k) => {
    const letter = k.closest('[data-letter]') ?? k.querySelector('[data-letter]');
    if (letter) return [`letter ${letter.getAttribute('data-letter')}${colorOf(k).map((c) => ` ${c}`).join('')}`];
    if (/pill|running/.test(k.className)) return [`state ${k.textContent}`];
    if (/flag/.test(k.className)) return [`flag ${k.textContent}`];
    const name = NAMES.find((n) => k.textContent?.startsWith(n));
    return name ? [`name ${name}`] : [];
  });

describe('the computer colour in the top bar', () => {
  it('wide trigger: the shown computer\'s decorative mark precedes the flag and the state follows the name', () => {
    mount(<ComputerSwitcher />);
    const [mark] = marks(trigger());
    expect(colorOf(trigger())).toEqual(['#E5484D']);
    expect(mark!.getAttribute('aria-hidden')).toBe('true');
    expect((mark as HTMLElement).style.getPropertyValue('--computer')).toBe('#E5484D');
    expect(orderOf(trigger())).toEqual(['letter W #E5484D', 'flag 🇸🇬', 'name web-prod-1', 'state Running']);
    // The letter adds nothing to the name and state.
    expect(trigger()).toHaveAccessibleName(/^web-prod-1 Running Computer$/);
  });

  it('wide trigger and phone chip show the SELECTED computer\'s mark, in order, not the first one\'s', () => {
    mount(<ComputerSwitcher />, { computerId: 'c2' });
    expect(orderOf(trigger())).toEqual(['letter D #3E63DD', 'flag 🇩🇪', 'name db-1', 'state Stopped']);
    cleanup();
    mount(<PhoneContext />, { computerId: 'c2' });
    expect(orderOf(chip())).toEqual(['letter D #3E63DD', 'flag 🇩🇪', 'name db-1', 'state Stopped']);
  });

  it('menu rows: each computer with a colour shows its own mark; one without shows none', async () => {
    mount(<ComputerSwitcher />);
    await press(trigger());
    const items = Array.from(document.querySelectorAll('[role="menu"] [role^="menuitem"]'));
    const row = (name: string) => items.find((m) => m.textContent?.includes(name))!;
    expect(colorOf(row('web-prod-1'))).toEqual(['#E5484D']);
    expect(colorOf(row('db-1'))).toEqual(['#3E63DD']);
    expect(colorOf(row('plain'))).toEqual([]);
    // Order in each row: letter, name, state (the flag belongs to the place, which these have none of).
    expect(orderOf(row('web-prod-1'))).toEqual(['letter W #E5484D', 'name web-prod-1', 'state Running']);
    expect(orderOf(row('db-1'))).toEqual(['letter D #3E63DD', 'name db-1', 'state Stopped']);
    expect(orderOf(row('plain'))).toEqual(['letter P', 'name plain', 'state Running']);
  });

  it('All computers and a computer the list does not hold: no mark on the trigger', () => {
    mount(<ComputerSwitcher />, { computerId: undefined });
    expect(marks(trigger())).toHaveLength(0);
    cleanup();
    mount(<ComputerSwitcher />, { computerId: 'gone' });
    expect(marks(trigger())).toHaveLength(0);
  });

  it('a name too long for the bar is cut at its own end, also in a right-to-left page', () => {
    // The browser puts "…" where the box's own direction ends: a Latin name in an Arabic page lost its start ("…as").
    mount(<><ComputerSwitcher /><PhoneContext /></>);
    for (const at of [trigger(), chip()]) expect(within(at).getByText('web-prod-1')).toHaveAttribute('dir', 'auto');
  });

  it('phone chip and its sheet rows show the marks', async () => {
    mount(<PhoneContext />);
    expect(colorOf(chip())).toEqual(['#E5484D']);
    expect(orderOf(chip())).toEqual(['letter W #E5484D', 'flag 🇸🇬', 'name web-prod-1', 'state Running']);
    await press(chip());
    const list = screen.getByRole('heading', { name: 'Computer' }).nextElementSibling as HTMLElement;
    const rows = Array.from(list.querySelectorAll('li'));
    const byName = (n: string) => rows.find((li) => li.textContent?.includes(n))!;
    expect(colorOf(byName('web-prod-1'))).toEqual(['#E5484D']);
    expect(colorOf(byName('db-1'))).toEqual(['#3E63DD']);
    expect(colorOf(byName('plain'))).toEqual([]);
    const button = (n: string) => byName(n).querySelector('button')!;
    expect(orderOf(button('web-prod-1'))).toEqual(['letter W #E5484D', 'name web-prod-1', 'state Running']);
    expect(orderOf(button('db-1'))).toEqual(['letter D #3E63DD', 'name db-1', 'state Stopped']);
    expect(orderOf(button('plain'))).toEqual(['letter P', 'name plain', 'state Running']);
  });

  it('phone chip: no mark for All computers, a computer the list does not hold, or one without a colour', () => {
    for (const computerId of [undefined, 'gone', 'c3']) {
      mount(<PhoneContext />, { computerId });
      expect(marks(chip())).toHaveLength(0);
      cleanup();
    }
  });

  it('a value that is not a hex colour, even handed straight to the shell, draws nothing', async () => {
    const bad: ShellComputer = { ...WEB, color: 'red;background:url(x)' };
    mount(<ComputerSwitcher />, { computers: [bad] });
    expect(marks(trigger())).toHaveLength(0);
    expect(trigger().innerHTML).not.toContain('url(');
  });
});
