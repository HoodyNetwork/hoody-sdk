// A server's name: its card says the plan, the place, the size, the disk and the date that counts, from what was read already.
// drawn: every case needs a made-up clock and pointer, which would change the cases of another file
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { capture, keepPlans, resetServerFacts } from '@core';
import { ShellDataProvider, type ShellComputer } from '../../shell/context';
import { PagesProvider } from '../../shell/pageLinks';
import { ComputerHover } from '../controls/ComputerHover';
import { ServerHover } from '../controls/ServerHover';
import { useServerTips } from '../controls/serverTip';

const LYNX = 'aaaaaaaaaaaaaaaaaaaaaaa1', METAL = 'aaaaaaaaaaaaaaaaaaaaaaa2';
const borealis: ShellComputer = { id: 'b1b2c3d4e5f60718293a4b5d', name: 'borealis', flag: '🇩🇪', place: 'Frankfurt, Germany', server: { id: LYNX, name: 'Bright Lynx', saved: true, host: 'crisp-wren-dee', city: 'Frankfurt' }, serverFacts: { id: LYNX, kind: 'paid', cpu: 4, ram: 8, disk: 100, until: '2099-01-20T12:00:00Z' } };
const dune: ShellComputer = { id: 'c1b2c3d4e5f60718293a4b5e', name: 'dune', server: { id: METAL, name: 'Dedicated · Gravelines · 6 dedicated cores · 128 GB' }, serverFacts: { id: METAL, kind: 'dedicated', cpu: 6, ram: 128 } };
const bare: ShellComputer = { id: 'd1b2c3d4e5f60718293a4b5f', name: 'bare', server: { name: 'Swift Otter' } };
const gone: ShellComputer = { ...borealis, id: 'e1b2c3d4e5f60718293a4b50', lifecycle: 'gone' };

const Shell = ({ children }: { children: ReactNode }) => (
  <PagesProvider pages={[{ id: 'computers', path: '/computers' }] as never}>
    <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [borealis, dune, bare, gone] }}>{children}</ShellDataProvider>
  </PagesProvider>
);
const show = (computer: string) => render(<Shell><ServerHover computer={computer}><a href="#x">the server</a></ServerHover></Shell>);
const card = () => document.querySelector<HTMLElement>('[data-hover-card]');
const facts = () => [...card()!.querySelectorAll('dl > div')].map((d) => [d.querySelector('dt')!.textContent, d.querySelector('dd')!.textContent!.replace(/\s/g, ' ')]);
let under: Element | null = null;
const matches = Element.prototype.matches;
const rest = () => {
  const el = screen.getByRole('link', { name: 'the server' });
  under = el;
  const words = el.closest('span')!;
  fireEvent.pointerEnter(words, { pointerType: 'mouse', clientX: 10, clientY: 10 });
  fireEvent.pointerMove(words, { pointerType: 'mouse', clientX: 10, clientY: 10 });
  act(() => { vi.advanceTimersByTime(600); });
};
const plan = (more: object = {}) => act(() => keepPlans({ total: 1, data: [{ id: 's1', state: 'active', auto_renew: false, server_id: LYNX, paid_through: '2099-01-20T12:00:00Z', plan: { title: 'Plus', resources: { cpu_cores: 6, ram_gb: 12, disk_limit_gb: 160 } }, ...more }] }, capture().account, 1));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  under = null;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function on(this: Element, q: string) {
    return q === ':hover' ? under !== null && this.contains(under) : matches.call(this, q);
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(100, 100, 60, 20));
});
afterEach(() => {
  act(() => { vi.runOnlyPendingTimers(); resetServerFacts(); });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a server by its name', () => {
  it('says what the computer\'s row tells while no plan was read', () => {
    show(borealis.id);
    rest();
    expect(card()).toHaveTextContent('Bright Lynx');
    expect(card()).toHaveTextContent('Paid plan');
    expect(card()).toHaveTextContent('Frankfurt, Germany');
    expect(facts()).toEqual([['Size', '4 vCPU · 8 GB'], ['Paid until', 'Jan 20, 2099'], ['Disk', '100 GB']]);
    expect(card()!.querySelector('a')).toHaveAttribute('href', `/computers/servers?server=${LYNX}`);
  });

  it('with the plan read: its title and its own size', () => {
    plan();
    show(borealis.id);
    rest();
    expect(card()).toHaveTextContent('Plus plan');
    expect(facts()).toEqual([['Size', '6 vCPU · 12 GB'], ['Paid until', 'Jan 20, 2099'], ['Disk', '160 GB']]);
  });

  it('the card of a computer on it says the same size', () => {
    plan();
    render(<Shell><ComputerHover id={borealis.id} name="borealis"><a href="#x">the server</a></ComputerHover></Shell>);
    rest();
    expect(facts()).toContainEqual(['Size', '6 vCPU · 12 GB']);
  });

  it('an unpaid plan says so, and a screen reader hears it first', () => {
    plan({ state: 'past_due', paid_through: '2026-12-28T12:00:00Z' });
    show(borealis.id);
    expect(screen.getByRole('link', { name: 'the server' })).toHaveAccessibleDescription(/^Unpaid\. Plus plan\. Frankfurt, Germany/);
    rest();
    expect(card()).toHaveTextContent('Unpaid');
    expect(facts()).toContainEqual(['Was paid until', 'Dec 28, 2026']);
  });

  it('an older read that answers after a newer whole list changes nothing', () => {
    const list = (state: string) => ({ total: 1, data: [{ id: 's1', state, auto_renew: false, server_id: LYNX, paid_through: '2099-01-20T12:00:00Z', plan: { title: 'Plus' } }] });
    act(() => { keepPlans(list('active'), capture().account, 20); keepPlans({ total: 2, data: [...list('past_due').data, { id: 's0', state: 'past_due', server_id: LYNX }] }, capture().account, 10); });
    show(borealis.id);
    rest();
    expect(facts()).toContainEqual(['Paid until', 'Jan 20, 2099']);
  });

  it('a plan read before it renewed does not say that it is over', () => {
    plan({ paid_through: '2026-12-01T12:00:00Z' });
    show(borealis.id);
    rest();
    expect(facts()).toContainEqual(['Paid until', 'Jan 20, 2099']);
  });

  it('a name that holds the size is not followed by it again; what is unknown has no line', () => {
    show(dune.id);
    rest();
    expect(card()).toHaveTextContent('Bare metal');
    expect(facts()).toEqual([]);
  });

  it.each([['the list tells nothing more', bare.id], ['the computer is gone', gone.id], ['no such computer', 'x']])('no card where %s, and the link stays', (_, id) => {
    show(id);
    rest();
    expect(card()).toBeNull();
  });
});

it('a table\'s group says the same facts as lines, at most six', () => {
  plan({ state: 'past_due', paid_through: '2026-12-28T12:00:00Z' });
  const { result } = renderHook(() => useServerTips(), { wrapper: Shell });
  expect(result.current(borealis.id).tip?.map((l) => l.replace(/\s/g, ' '))).toEqual(['Bright Lynx', 'crisp-wren-dee', 'Frankfurt, Germany', 'Unpaid', 'Plus plan · 6 vCPU · 12 GB', 'Was paid until Dec 28, 2026']);
  expect(result.current(bare.id).tip).toEqual(['Swift Otter']);
});
