// Vitest: the question before a Retry in the dock names the computer as the list names it now. The engine keeps the name of
// the moment it was made: none while the list was still loading, the old one after a rename.
import { cleanup, render, screen } from '@app/testing';
import { afterEach, expect, it } from 'vitest';
import { interpolate } from '@kit';
import words from '@kit/agent/SessionView.strings.en.json';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { DockRetry } from './Column';
import type { AskEngine } from './engine';

afterEach(cleanup);
const shell = (name: string): ShellData => ({ realms: [], realmId: 'r1', computers: [{ id: 'c1', name, running: true }, { id: 'c2', name: 'borealis', running: true }] as ShellData['computers'] });
const show = (made: string, now: string) => render(
  <ShellDataProvider value={shell(now)}><DockRetry eng={{ slot: { computer: 'c1', name: made } } as unknown as AskEngine} confirm={() => Promise.resolve(true)} close={() => undefined} /></ShellDataProvider>,
);

it.each([['', 'atlas'], ['old-name', 'atlas']])('made as "%s", now %s: the question says the name of now', (made, now) => {
  show(made, now);
  expect(screen.getByRole('alertdialog')).toHaveTextContent(interpolate(words['sv.retryConfirmBody'], { computer: now }));
});
it('a computer that left the list keeps the name the engine has', () => {
  render(<ShellDataProvider value={{ ...shell('x'), computers: [] }}><DockRetry eng={{ slot: { computer: 'c1', name: 'atlas' } } as unknown as AskEngine} confirm={() => Promise.resolve(true)} close={() => undefined} /></ShellDataProvider>);
  expect(screen.getByRole('alertdialog')).toHaveTextContent(interpolate(words['sv.retryConfirmBody'], { computer: 'atlas' }));
});
