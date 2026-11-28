// The inspector belongs to the program of one computer: when another computer becomes current and shows a program
// under the same row key, nothing the last one had open (the start-a-port dialog, its draft) carries over.
import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { chooseComputer, fixtureWorld } from '@core';
import { opsStore } from './parts/ops';
import page from './page';
import strings from './strings.en.json';

const named = (n: string) => {
  const c = fixtureWorld.computers.find((x) => x.name === n);
  if (!c) throw new Error(`no ${n}`);
  return c;
};

beforeEach(() => opsStore.reset());

describe('programs: the inspector after a computer switch', () => {
  it('an open start-a-port dialog of the same row key closes, and its draft is gone', async () => {
    await renderPage(page, { path: '/programs?sel=prog%3A2' });
    // Both computers' lists read once, so the switch below draws the cached list at once and the inspector of the
    // same row key would stay mounted.
    await screen.findByRole('region', { name: 'Details' });
    await act(async () => {
      chooseComputer(named('borealis'));
    });
    await screen.findByRole('region', { name: 'Details' }, { timeout: 8000 });
    await act(async () => {
      chooseComputer(named('atlas'));
    });
    const pane = await screen.findByRole('region', { name: 'Details' }, { timeout: 8000 });
    await userEvent.click(await within(pane).findByRole('button', { name: strings['port.startA'] }, { timeout: 8000 }));
    const dlg = await screen.findByRole('dialog', { name: /^Start a port/ });
    await userEvent.type(within(dlg).getByRole('textbox', { name: strings['port.start'] }), '8002');
    await act(async () => {
      chooseComputer(named('borealis'));
    });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /^Start a port/ })).toBeNull(), { timeout: 8000 });
    expect(screen.queryByDisplayValue('8002')).toBeNull();
  }, 40000);
});
