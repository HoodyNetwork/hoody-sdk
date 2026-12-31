// The three dots of a browser's row in the left menu: the entries of its own page, for that browser. Restart and stop ask on the page.
import { expect, it } from 'vitest';
import { answers, containersRoute, fixtureWorld, reply } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { ActionMenu } from '@kit';
import { useBrowserRows } from './menu';
import page from './page';
import strings from './strings.en.json';
import View from './view';

const LONG = { timeout: 20_000 };
const LIMIT = 60_000;

function Rows() {
  return <nav aria-label="rows">{useBrowserRows().map((r) => <div key={r.key} data-row-key={r.key}><ActionMenu label={r.tip} items={r.menu} /></div>)}</nav>;
}
const both = { ...page, load: async () => ({ default: () => <><Rows /><View /></> }) } as typeof page;

it('Logs in the dots of a running browser opens its console alone', async () => {
  await renderPage(both, { path: '/browsers', rules: [reply(containersRoute, answers.ok({ data: { computers: [...fixtureWorld.computers] } }))] });
  const nav = await screen.findByRole('navigation', { name: 'rows' }, LONG);
  await waitFor(() => expect(within(nav).getAllByRole('button').length).toBeGreaterThan(1), LONG);
  let opened = false;
  for (const dots of within(nav).getAllByRole('button').reverse()) {
    await userEvent.click(dots);
    const menu = await screen.findByRole('menu', undefined, LONG);
    // Only a browser that can be used has a console to read.
    const logs = within(menu).queryByRole('menuitem', { name: 'Logs' });
    if (logs) { await userEvent.click(logs); opened = true; break; }
    await userEvent.keyboard('{Escape}');
  }
  expect(opened).toBe(true);
  expect(await screen.findByRole('dialog', { name: strings.console }, LONG)).toBeInTheDocument();
}, LIMIT);

it('Stop in the dots of one browser asks about that one, with its name', async () => {
  await renderPage(both, { path: '/browsers', rules: [reply(containersRoute, answers.ok({ data: { computers: [...fixtureWorld.computers] } }))] });
  const nav = await screen.findByRole('navigation', { name: 'rows' }, LONG);
  await waitFor(() => expect(within(nav).getAllByRole('button').length).toBeGreaterThan(1), LONG);
  // One after the other until one can be stopped: a sample browser that is off offers only a new look.
  let tip = '';
  for (const dots of within(nav).getAllByRole('button').reverse()) {
    tip = dots.getAttribute('aria-label') ?? '';
    await userEvent.click(dots);
    const menu = await screen.findByRole('menu', undefined, LONG);
    expect(within(menu).getByRole('menuitem', { name: strings.refresh })).toBeInTheDocument();
    expect(within(menu).queryByRole('menuitem', { name: strings.record }), 'a recording starts only where the browser is seen').toBeNull();
    const stop = within(menu).queryByRole('menuitem', { name: strings.stop });
    if (stop) { await userEvent.click(stop); break; }
    await userEvent.keyboard('{Escape}');
    tip = '';
  }
  expect(tip).not.toBe('');
  const asks = await screen.findByRole('alertdialog', undefined, LONG);
  expect(asks).toHaveTextContent(tip);
  await waitFor(() => expect(within(asks).getByRole('button', { name: strings.stop })).toBeEnabled(), LONG);
}, LIMIT);
