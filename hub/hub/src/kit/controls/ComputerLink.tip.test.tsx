// ComputerLink's tip: on hover and on keyboard focus the name says which server the computer runs on, the server's name
// first and its city under it, out of the computers the shell has listed. Nothing shows where that list does not know, for a
// computer that is gone, and on a name that is text.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { computerSel } from '@core';
import { ShellDataProvider, type ShellComputer } from '../../shell/context';
import { PagesProvider } from '../../shell/pageLinks';
import { ComputerLink } from './ComputerLink';

const ATLAS = 'a1b2c3d4e5f60718293a4b5c';
const EMBER = 'b1b2c3d4e5f60718293a4b5d';
const atlas: ShellComputer = { id: ATLAS, name: 'atlas', lifecycle: 'running', server: { name: 'Bright Lynx', city: 'Denver' } };
const ember: ShellComputer = { id: EMBER, name: 'ember', lifecycle: 'running', server: { name: 'مختبر' } };

const tree = (computers: readonly ShellComputer[], ui: ReactNode) => (
  <PagesProvider pages={[{ id: 'computers', path: '/computers' }] as never}>
    <ShellDataProvider value={{ realms: [], realmId: 'all', computers }}>{ui}</ShellDataProvider>
  </PagesProvider>
);
const link = (name: string) => screen.getByRole('link', { name });
const lines = (tip: HTMLElement) => [...tip.querySelectorAll('bdi')].map((b) => b.textContent);
/** Tab to the next link: React Aria shows the tip of a link the keyboard reaches at once. */
const tabTo = async (name: string) => {
  await userEvent.tab();
  expect(link(name)).toHaveFocus();
};

describe('ComputerLink: the server on hover and focus', () => {
  it('keyboard focus shows the server, then its city, as the description of the link; its name stays the computer alone', async () => {
    render(tree([atlas], <ComputerLink name="atlas" id={ATLAS} />));
    // Nothing is added to what a screen reader reads down a table: no description until the link has the focus.
    expect(link('atlas')).not.toHaveAttribute('aria-describedby');
    await tabTo('atlas');
    const tip = await screen.findByRole('tooltip');
    expect(lines(tip)).toEqual(['Bright Lynx', 'Denver']);
    expect(link('atlas')).toHaveAccessibleDescription(/Bright Lynx\s*Denver/);
    expect(document.body.innerHTML).not.toContain(ATLAS);
  });

  it('the exact name stands under the saved one, and is the first line while the list tells no other', async () => {
    const exact: ShellComputer = { ...atlas, server: { name: 'Bright Lynx', saved: true, host: 'crisp-wren-dee-us', city: 'Denver' } };
    const alone: ShellComputer = { ...ember, server: { name: 'crisp-wren-dee-us' } };
    render(tree([exact, alone], <><ComputerLink name="atlas" id={ATLAS} /><ComputerLink name="ember" id={EMBER} /></>));
    await tabTo('atlas');
    expect(lines(await screen.findByRole('tooltip'))).toEqual(['Bright Lynx', 'crisp-wren-dee-us', 'Denver']);
    await tabTo('ember');
    await waitFor(() => expect(lines(screen.getByRole('tooltip'))).toEqual(['crisp-wren-dee-us']));
  });

  it('a server saved under its exact name, or under its city\'s, says that name once', async () => {
    const exact: ShellComputer = { ...atlas, server: { name: 'crisp-wren-dee-us', saved: true, host: 'crisp-wren-dee-us', city: 'Denver' } };
    const city: ShellComputer = { ...ember, server: { name: 'Denver', saved: true, host: 'crisp-wren-dee-us', city: 'Denver' } };
    render(tree([exact, city], <><ComputerLink name="atlas" id={ATLAS} /><ComputerLink name="ember" id={EMBER} /></>));
    await tabTo('atlas');
    expect(lines(await screen.findByRole('tooltip'))).toEqual(['crisp-wren-dee-us', 'Denver']);
    await tabTo('ember');
    await waitFor(() => expect(lines(screen.getByRole('tooltip'))).toEqual(['Denver', 'crisp-wren-dee-us']));
  });

  it('a resting pointer shows it too', async () => {
    render(tree([atlas], <ComputerLink name="atlas" id={ATLAS} cut />));
    // React Aria opens a tooltip on hover once the pointer is the input in use (as after any mouse move in a browser).
    await userEvent.click(document.body);
    await userEvent.hover(link('atlas'));
    expect(lines(await screen.findByRole('tooltip', {}, { timeout: 3000 }))).toEqual(['Bright Lynx', 'Denver']);
  });

  it('found by its handle as by its id; a server with no known city is one line', async () => {
    render(tree([atlas, ember], <ComputerLink name="ember" handle={computerSel(ember)} />));
    await tabTo('ember');
    expect(lines(await screen.findByRole('tooltip'))).toEqual(['مختبر']);
  });

  it('no tip while the server is not known, for a computer the list does not hold and for one that is gone', async () => {
    const { server: _server, ...silent } = atlas;
    const gone: ShellComputer = { ...ember, lifecycle: 'gone' };
    const known: ShellComputer = { ...atlas, id: 'c1b2c3d4e5f60718293a4b5e', name: 'cedar' };
    render(tree([silent, gone, known], (
      <>
        <ComputerLink name="atlas" id={ATLAS} />
        <ComputerLink name="ember" id={EMBER} />
        <ComputerLink name="birch" id="d1b2c3d4e5f60718293a4b5f" />
        <ComputerLink name="cedar" id={known.id} />
      </>
    )));
    for (const name of ['atlas', 'ember', 'birch']) {
      await tabTo(name);
      expect(screen.queryByRole('tooltip')).toBeNull();
      expect(link(name)).not.toHaveAttribute('aria-describedby');
    }
    // The same way of asking does show one that is known.
    await tabTo('cedar');
    expect(lines(await screen.findByRole('tooltip'))).toEqual(['Bright Lynx', 'Denver']);
  });

  it('a list that answers later gives the tip to the same link, which keeps the focus, and nothing is sent', async () => {
    const sent = vi.spyOn(globalThis, 'fetch');
    const ui = <ComputerLink name="atlas" id={ATLAS} />;
    const { rerender } = render(tree([], ui));
    await tabTo('atlas');
    const before = link('atlas');
    rerender(tree([atlas], ui));
    expect(link('atlas')).toBe(before);
    expect(before).toHaveFocus();
    await userEvent.tab();
    await userEvent.tab({ shift: true });
    await waitFor(() => expect(before).toHaveFocus());
    expect(lines(await screen.findByRole('tooltip'))).toEqual(['Bright Lynx', 'Denver']);
    expect(sent).not.toHaveBeenCalled();
    sent.mockRestore();
  });

  it('plain: the name is text inside its button, with no tip and no stop of its own', async () => {
    render(tree([atlas], <button type="button">Open <ComputerLink name="atlas" id={ATLAS} plain /></button>));
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Open atlas' })).toHaveFocus();
    await userEvent.tab();
    expect(document.body).toHaveFocus();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('with a flag the link holds the flag and the name, and is named by the name alone', () => {
    render(tree([atlas], <ComputerLink name="atlas" id={ATLAS} flag="US" variant="nav" />));
    const flag = link('atlas').querySelector('[aria-hidden="true"]');
    expect(flag?.textContent).toBe('🇺🇸');
  });
});
