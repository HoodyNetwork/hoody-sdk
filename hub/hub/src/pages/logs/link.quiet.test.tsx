// A link that names the computer already shown, on a Logs page with nothing to list: the page draws its quiet window, opened by the
// link as well as when the link follows on the page still open, and the parameter goes.
import { computerSel, fixtureWorld } from '@core';
import { act, renderPage, screen, waitFor } from '@app/testing';
import { expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const VIEW = 'src=everything&win=24h';
const LINK = `/logs?computer=${encodeURIComponent(computerSel(fixtureWorld.current))}&${VIEW}`;
const QUIET = /^Nothing happened/;
const LONG = { timeout: 15_000 };

it('opened by the link', async () => {
  const r = await renderPage(page, { state: 'empty', path: LINK });
  expect(await screen.findByText(QUIET, {}, LONG)).toBeInTheDocument();
  expect(r.router.state.location.href).not.toMatch(/[?&]computer=/);
  expect(screen.queryByRole('button', { name: strings.clear })).toBeNull(); // the computer is no filter to clear
}, 40_000);

it('the link follows on the page still open', async () => {
  const r = await renderPage(page, { state: 'empty', path: `/logs?${VIEW}` });
  await screen.findByText(QUIET, {}, LONG);
  await act(async () => { await r.router.navigate({ href: LINK } as never); });
  await waitFor(() => expect(r.router.state.location.href).not.toMatch(/[?&]computer=/), LONG);
  expect(await screen.findByText(QUIET, {}, LONG)).toBeInTheDocument();
}, 60_000);
