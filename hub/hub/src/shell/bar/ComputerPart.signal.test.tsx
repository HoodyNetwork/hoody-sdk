// The live signal in the computer's button: its bars stand in the place of the dot, its words in the button's name, its figure in the open list.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { RouterProvider } from 'react-aria-components';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellComputer, type ShellData } from '../context';
import { render } from '../testing/inHub';
import type { ServerSignal } from './signal';

const at = vi.hoisted(() => ({ signal: undefined as unknown, near: [] as unknown[], going: undefined as string | undefined }));
vi.mock('@core', async (load) => ({ ...(await load<object>()), useCan: () => true }));
// The readings beside the open list are the Computers page's own.
vi.mock('./glance', () => ({ Glance: () => null }));
vi.mock('./signal', () => ({ useServerSignal: (c: { id: string } | undefined, near?: boolean) => { at.near.push(near); return c?.id === 'c1' ? at.signal : undefined; } }));
vi.mock('@kit/pick/useComputerPower', async (load) => { const real = await load<{ useComputerPower: () => object }>(); return { ...real, useComputerPower: () => { const power = real.useComputerPower(); return at.going ? { ...power, going: () => at.going } : power; } }; });
import { PhoneContext } from '../Switchers';
import { ComputerPart } from './ComputerPart';

const slow: ServerSignal = { bars: 1, ms: 190, you: { place: 'Singapore', country: 'SG' }, there: { place: 'Paris', country: 'FR' }, known: true, same: false, far: true, free: true, vpn: false };
const ATLAS = { id: 'c1', name: 'atlas', state: 'running', running: true, location: 'Paris · Swift Otter', flag: 'FR' } as ShellComputer;
const CEDAR = { id: 'c2', name: 'cedar', state: 'stopped', running: false } as ShellComputer;
const show = (node: ReactNode, chosen: string, silent: readonly string[] = []) => render(<RouterProvider navigate={vi.fn()}><ShellDataProvider value={{ realms: [], realmId: '', computers: [ATLAS, CEDAR], computerId: chosen, clearComputer: vi.fn(), setComputer: vi.fn() } as unknown as ShellData} silent={silent}>{node}</ShellDataProvider></RouterProvider>);
const mount = (signal: ServerSignal | undefined, chosen = 'c1', silent: readonly string[] = []) => {
  at.signal = signal;
  at.near.length = 0;
  show(<ComputerPart />, chosen, silent);
  return screen.getByRole('button', { name: /Computer$/ });
};
const bars = (el: Element) => el.querySelectorAll('svg[viewBox="0 0 14 11"] rect').length;
afterEach(() => { cleanup(); at.going = undefined; });

describe('the signal in the button', () => {
  it('draws five bars in place of the dot and says state, connection and figure', () => {
    const button = mount(slow);
    expect(bars(button)).toBe(5);
    expect(button).toHaveAccessibleName(/^atlas,? ?Running, connection very slow, 190 ms,? ?Computer$/);
  });
  it('without a measurement the dot and its tip stay', () => {
    const button = mount(undefined);
    expect(bars(button)).toBe(0);
    expect(button).toHaveAccessibleName(/^atlas,? ?Running,? ?Computer$/);
    expect(button.closest('[title]')).not.toBeNull();
  });
  it('a computer that does not run has its own sign', () => {
    const button = mount(slow, 'c2');
    expect(bars(button)).toBe(0);
    expect(button).toHaveAccessibleName(/Stopped/);
  });
  it('asks where this browser is only while the pointer or the focus is there', () => {
    const button = mount(slow);
    expect(at.near).not.toContain(true);
    act(() => { fireEvent.focus(button); });
    expect(at.near.at(-1)).toBe(true);
    act(() => { fireEvent.blur(button); });
    expect(at.near.at(-1)).toBe(false);
    act(() => { fireEvent.pointerOver(button); });
    expect(at.near.at(-1)).toBe(true);
    act(() => { fireEvent.pointerOut(button); });
    expect(at.near.at(-1)).toBe(false);
  });
  it('the open list has the figure in the row of this computer alone', async () => {
    const button = mount(slow);
    await act(async () => { fireEvent.click(button); });
    const rows = screen.getAllByRole('option');
    expect(rows.filter((r) => within(r).queryByText('190 ms')).map((r) => r.textContent)).toEqual([expect.stringContaining('atlas')]);
  });
});

describe('a computer that is listed as running but does not answer, or is being restarted', () => {
  const chip = (silent: readonly string[] = []) => { at.signal = slow; show(<PhoneContext />, 'c1', silent); return screen.getByRole('button', { name: /atlas/ }); };
  it('the phone has the bars while it runs', () => {
    const button = chip();
    expect(bars(button)).toBe(5);
    expect(button).toHaveAccessibleName(/Running, connection very slow, 190 ms/);
  });
  it('without an answer its own sign stands, on the phone and in the bar', () => {
    for (const place of [() => chip(['c1']), () => mount(slow, 'c1', ['c1'])]) {
      const button = place();
      expect(bars(button)).toBe(0);
      expect(button).not.toHaveAccessibleName(/connection/);
      cleanup();
    }
  });
  it('nor does the open list or the sheet of the phone show a figure', async () => {
    const button = mount(slow, 'c1', ['c1']);
    await act(async () => { fireEvent.click(button); });
    expect(screen.getAllByRole('option').length).toBeGreaterThan(1);
    expect(screen.queryByText(/190 ms/)).toBeNull();
    cleanup();
    const phone = chip(['c1']);
    await act(async () => { fireEvent.click(phone); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'About atlas' })); });
    expect(screen.queryByText(/190 ms/)).toBeNull();
  });
  it('a restart says so, on the phone and in the bar', () => {
    at.going = 'restart';
    for (const place of [() => chip(), () => mount(slow)]) {
      const button = place();
      expect(bars(button)).toBe(0);
      expect(button).toHaveAccessibleName(/Restarting/);
      cleanup();
    }
  });
});

describe('what the card says of plans', () => {
  const says = (more: Partial<ServerSignal>) => { const button = mount({ ...slow, ...more }); const words = document.getElementById(button.getAttribute('aria-describedby') ?? '')?.textContent; cleanup(); return words; };
  it('offers a nearer place only from another country that is known', () => {
    expect(says({})).toMatch(/With a paid plan/);
    expect(says({ known: false, far: false, you: { place: '', country: undefined } })).toBe('Paris. This is the delay between you and your free server.');
    expect(says({ same: true, far: false })).not.toMatch(/paid plan/);
    expect(says({ vpn: true })).not.toMatch(/paid plan/);
  });
});
