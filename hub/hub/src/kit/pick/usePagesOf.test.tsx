// Vitest: a server, a computer or a realm named in a picker's detail or on a card leads to its own page; what has none stays words.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { computerHref, computerSel } from '@core';
import { ShellDataProvider, type ShellComputer } from '../../shell/context';
import { PagesProvider } from '../../shell/pageLinks';
import { HoverCardBody } from '../overlays/HoverCard';
import { ComputerPick, type PickComputer } from './ComputerPick';
import { usePagesOf, type PagesOf } from './usePagesOf';

const atlas: ShellComputer = { id: 'a1b2c3d4e5f60718293a4b5c', name: 'atlas', state: 'running', server: { name: 'Vivid Hawk' }, serverFacts: { id: 'srv1', kind: 'paid' } };
const cedar: ShellComputer = { id: 'c1b2c3d4e5f60718293a4b5e', name: 'cedar', state: 'stopped', server: { name: 'Old Pine' }, serverFacts: { id: 'srv2', kind: 'paid', ended: true } };
const twin = (id: string): ShellComputer => ({ id, name: 'twin', state: 'running' });
const REALMS = [{ id: 'r1', name: 'Personal' }, { id: 'r2', name: 'Work' }, { id: 'r3', name: 'Work' }];
const PAGES = ['computers', 'realms'].map((id) => ({ id, path: `/${id}` }));

const show = (ui: ReactNode, pages = PAGES) => render(
  <PagesProvider pages={pages as never}>
    <ShellDataProvider value={{ realms: REALMS, realmId: 'all', computers: [atlas, cedar, twin('t1'), twin('t2')] }}>{ui}</ShellDataProvider>
  </PagesProvider>,
);
const pagesOf = (pages = PAGES): PagesOf => {
  let got: PagesOf | undefined;
  const Read = () => { got = usePagesOf(); return null; };
  show(<Read />, pages);
  return got!;
};
const goes = (a: HTMLElement) => a.getAttribute('href')?.replace(/^#/, '');

it('knows the page of a server, a computer and a realm', () => {
  const p = pagesOf();
  expect(p.server(atlas.id)).toBe('/computers/servers?server=srv1');
  expect(p.server('elsewhere', 'srv9')).toBe('/computers/servers?server=srv9');
  expect(p.computer({ name: 'atlas' })).toBe(computerHref(computerSel(atlas)));
  expect(p.realm({ name: 'Personal' })).toBe('/realms/r1');
  expect(p.realm({ id: 'r3', name: 'Work' })).toBe('/realms/r3');
});

it('gives no page for a server that ended, a name two have, a realm that is gone, or without that page', () => {
  const p = pagesOf();
  expect(p.server(cedar.id, 'srv2')).toBeUndefined();
  expect(p.computer({ name: 'twin' })).toBeUndefined();
  expect(p.realm({ name: 'Work' })).toBeUndefined();
  expect(p.realm({ id: 'r9', name: 'Gone' })).toBeUndefined();
  expect(p.realm({ id: 'global', name: 'All realms' })).toBeUndefined();
  const none = pagesOf([]);
  expect([none.server(atlas.id), none.computer({ name: 'atlas' }), none.realm({ name: 'Personal' })]).toEqual([undefined, undefined, undefined]);
});

it('the computer picker: Server and Realm are links beside the list, and the window goes with the press', async () => {
  const rows: PickComputer[] = [{ id: atlas.id, name: 'atlas', running: true, state: 'Running', stateKind: 'running', shown: 'running', server: 'Vivid Hawk', realm: { name: 'Personal' } }];
  const onChange = vi.fn();
  show(<ComputerPick label="Left pane" computers={rows} value={atlas.id} onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', { name: /Left pane/ }));
  const list = await screen.findByRole('dialog');
  const server = within(list).getByRole('link', { name: 'Vivid Hawk' });
  expect(goes(server)).toBe('/computers/servers?server=srv1');
  expect(goes(within(list).getByRole('link', { name: 'Personal' }))).toBe('/realms/r1');
  expect(server.closest('button, [role="option"]')).toBeNull();
  await userEvent.click(server);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(onChange).not.toHaveBeenCalled();
});

it('a hover card: the fact is a link for the pointer, no Tab stop', () => {
  show(<HoverCardBody title="Chief" facts={[{ label: 'Computer', value: 'atlas', href: '/computers?sel=x', note: 'Vivid Hawk', noteHref: '/computers/servers?server=srv1' }, { label: 'Model', value: 'Any' }]} />);
  const links = [...document.querySelectorAll('a')];
  expect(links.map((a) => [a.textContent, goes(a), a.tabIndex])).toEqual([['atlas', '/computers?sel=x', -1], ['Vivid Hawk', '/computers/servers?server=srv1', -1]]);
});
