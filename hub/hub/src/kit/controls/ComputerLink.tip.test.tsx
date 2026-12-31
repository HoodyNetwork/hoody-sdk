// ComputerLink says which server the computer runs on, out of the computers the shell has listed: on its card, and as the
// link's description. Nothing is said where that list does not know, for a computer that is gone, and on a name that is text.
// What the card leads to: kit/thing/computer.test.tsx.
import { render, screen, waitFor, within } from '@testing-library/react';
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

describe('ComputerLink: the server', () => {
  it('is described by its server; its name stays the computer alone and the id is never shown', () => {
    render(tree([atlas], <ComputerLink name="atlas" id={ATLAS} />));
    // The place too: a flag beside the name is not read out.
    expect(link('atlas')).toHaveAccessibleDescription('Denver. Server: Bright Lynx');
    expect(document.body.innerHTML.replaceAll(/acid=\w+/g, '')).not.toContain(ATLAS);
  });

  it('says the name a person gave the server, not its exact one; the exact one where it is the only one', () => {
    const exact: ShellComputer = { ...atlas, server: { name: 'Bright Lynx', saved: true, host: 'crisp-wren-dee-us', city: 'Denver' } };
    const alone: ShellComputer = { ...ember, server: { name: 'crisp-wren-dee-us', saved: true, host: 'crisp-wren-dee-us' } };
    render(tree([exact, alone], <><ComputerLink name="atlas" id={ATLAS} /><ComputerLink name="ember" id={EMBER} /></>));
    expect(link('atlas')).toHaveAccessibleDescription('Denver. Server: Bright Lynx');
    expect(link('ember')).toHaveAccessibleDescription('Server: crisp-wren-dee-us');
  });

  it('the keyboard focus opens the card with the server and the city', async () => {
    render(tree([atlas], <ComputerLink name="atlas" id={ATLAS} cut />));
    await userEvent.tab();
    expect(link('atlas')).toHaveFocus();
    await waitFor(() => expect(document.querySelector('[data-hover-card]')).toHaveTextContent('Denver'), { timeout: 3000 });
    expect(document.querySelector('[data-hover-card]')).toHaveTextContent('Bright Lynx');
  });

  it('is found by its handle as by its id', () => {
    render(tree([atlas, ember], <ComputerLink name="ember" handle={computerSel(ember)} />));
    expect(link('ember')).toHaveAccessibleDescription('Server: مختبر');
  });

  it('says nothing for a computer the list does not hold and for one that is gone', () => {
    const gone: ShellComputer = { ...ember, lifecycle: 'gone' };
    render(tree([gone], <><ComputerLink name="ember" id={EMBER} /><ComputerLink name="birch" id="d1b2c3d4e5f60718293a4b5f" /></>));
    for (const name of ['ember', 'birch']) expect(link(name)).not.toHaveAttribute('aria-describedby');
  });

  it('a list that answers later describes the same link, which keeps the focus, and nothing is sent', async () => {
    const sent = vi.spyOn(globalThis, 'fetch');
    const ui = <ComputerLink name="atlas" id={ATLAS} />;
    const { rerender } = render(tree([], ui));
    await userEvent.tab();
    const before = link('atlas');
    rerender(tree([atlas], ui));
    expect(link('atlas')).toBe(before);
    expect(before).toHaveFocus();
    expect(before).toHaveAccessibleDescription('Denver. Server: Bright Lynx');
    expect(sent).not.toHaveBeenCalled();
    sent.mockRestore();
  });

  it('plain: the name is text inside its button, with no card and no stop of its own', async () => {
    render(tree([atlas], <button type="button">Open <ComputerLink name="atlas" id={ATLAS} plain /></button>));
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Open atlas' })).toHaveFocus();
    await userEvent.tab();
    expect(document.body).toHaveFocus();
  });

  it('with a flag the link holds the flag and the name, and the flag is read as its country, not as a picture', () => {
    render(tree([atlas], <ComputerLink name="atlas" id={ATLAS} flag="US" variant="nav" />));
    expect(within(link('United States atlas')).getByRole('img', { name: 'United States' }).textContent).toBe('🇺🇸');
  });
});
